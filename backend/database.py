"""SQLite 只读连接与元数据解析。"""
from __future__ import annotations

import os
import sqlite3
import tempfile
import uuid
from pathlib import Path
from typing import Any

# 上传文件保存目录
UPLOAD_DIR = Path(tempfile.gettempdir()) / "db_query_uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def save_upload(content: bytes, original_name: str) -> str:
    """保存上传文件，返回唯一 session_id（文件名）。"""
    safe_suffix = Path(original_name).suffix or ".db"
    session_id = f"{uuid.uuid4().hex}{safe_suffix}"
    file_path = UPLOAD_DIR / session_id
    file_path.write_bytes(content)
    return session_id


def get_file_path(session_id: str) -> str:
    file_path = UPLOAD_DIR / session_id
    if not file_path.exists():
        raise FileNotFoundError(f"会话不存在或已过期: {session_id}")
    return str(file_path)


def _connect(session_id: str) -> sqlite3.Connection:
    """以只读模式打开 SQLite 数据库。"""
    file_path = get_file_path(session_id)
    uri = f"file:{file_path}?mode=ro"
    conn = sqlite3.connect(uri, uri=True, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def get_schema(session_id: str) -> dict[str, Any]:
    """返回所有表名、字段、类型及前 5 行示例数据。"""
    conn = _connect(session_id)
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
        )
        table_names = [row["name"] for row in cur.fetchall()]

        tables: list[dict[str, Any]] = []
        for name in table_names:
            cur.execute(f'PRAGMA table_info("{name}");')
            columns = [
                {
                    "name": row["name"],
                    "type": row["type"],
                    "notnull": bool(row["notnull"]),
                    "pk": bool(row["pk"]),
                }
                for row in cur.fetchall()
            ]

            cur.execute(f'SELECT * FROM "{name}" LIMIT 5;')
            rows = [dict(r) for r in cur.fetchall()]

            # 行数统计（容错）
            try:
                cur.execute(f'SELECT COUNT(*) AS c FROM "{name}";')
                total = cur.fetchone()["c"]
            except sqlite3.DatabaseError:
                total = None

            tables.append(
                {
                    "name": name,
                    "columns": columns,
                    "sample": rows,
                    "row_count": total,
                }
            )

        return {"tables": tables, "table_count": len(tables)}
    finally:
        conn.close()


def execute_query(session_id: str, sql: str, limit: int = 500) -> dict[str, Any]:
    """在只读连接中执行 SQL，返回列与行。

    安全：连接本身只读，且只允许 SELECT / WITH 开头的语句。
    """
    stripped = sql.strip().rstrip(";").strip()
    if not stripped:
        raise ValueError("SQL 为空")
    # 仅允许只读查询
    first_word = stripped.split(None, 1)[0].upper()
    if first_word not in {"SELECT", "WITH", "PRAGMA"}:
        raise ValueError(f"仅允许 SELECT/WITH/PRAGMA 语句，拒绝: {first_word}")

    conn = _connect(session_id)
    try:
        cur = conn.cursor()
        # 强制加 LIMIT，避免大结果集
        limited_sql = stripped
        if first_word in {"SELECT", "WITH"} and "LIMIT" not in stripped.upper():
            limited_sql = f"SELECT * FROM ({stripped}) AS _q LIMIT {int(limit)};"
        cur.execute(limited_sql)
        rows = [dict(r) for r in cur.fetchall()]
        columns = [d[0] for d in cur.description] if cur.description else []
        return {"columns": columns, "rows": rows, "row_count": len(rows)}
    finally:
        conn.close()


def sample_field(session_id: str, table: str, column: str, limit: int = 20) -> dict[str, Any]:
    """采样指定字段的非空值，用于大模型分析文本字段的内容结构。

    返回该字段类型、采样值列表、平均长度、空值比例等。
    """
    # 校验表名/字段名存在，防注入
    schema = get_schema(session_id)
    table_info = next((t for t in schema["tables"] if t["name"] == table), None)
    if not table_info:
        raise ValueError(f"表不存在: {table}")
    col_info = next((c for c in table_info["columns"] if c["name"] == column), None)
    if not col_info:
        raise ValueError(f"字段不存在: {table}.{column}")

    conn = _connect(session_id)
    try:
        cur = conn.cursor()
        # 总行数与空值数
        cur.execute(
            f'SELECT COUNT(*) AS total, SUM(CASE WHEN "{column}" IS NULL OR "{column}" = \'\' THEN 1 ELSE 0 END) AS nulls FROM "{table}";'
        )
        stat = cur.fetchone()
        total = stat["total"] or 0
        nulls = stat["nulls"] or 0

        # 采样非空值
        cur.execute(
            f'SELECT "{column}" AS v FROM "{table}" WHERE "{column}" IS NOT NULL AND "{column}" != \'\' LIMIT {int(limit)};'
        )
        samples = [row["v"] for row in cur.fetchall()]

        lengths = [len(str(s)) for s in samples if s is not None]
        avg_len = sum(lengths) / len(lengths) if lengths else 0

        return {
            "table": table,
            "column": column,
            "type": col_info["type"] or "TEXT",
            "total_rows": total,
            "null_count": nulls,
            "null_ratio": round(nulls / total, 3) if total else 0,
            "samples": [str(s) for s in samples],
            "sample_count": len(samples),
            "avg_length": round(avg_len, 1),
            "max_sample_length": max(lengths) if lengths else 0,
        }
    finally:
        conn.close()

