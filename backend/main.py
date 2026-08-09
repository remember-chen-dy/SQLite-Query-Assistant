"""FastAPI 主应用：文件上传、表结构解析、自然语言查询、结果展示、对话历史。"""
from __future__ import annotations

import os
import threading
from collections import defaultdict
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

import database as db
import llm

app = FastAPI(title="SQLite 智能查询", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# 内存中保存每个会话的对话历史与表结构缓存
_history_lock = threading.Lock()
_history: dict[str, list[dict[str, Any]]] = defaultdict(list)
_schema_cache: dict[str, dict[str, Any]] = {}

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
FRONTEND_DIST = FRONTEND_DIR / "dist"  # 生产构建产物（vite build）


@app.get("/")
def index():
    """优先返回前端构建产物，否则返回开发提示页。"""
    dist_index = FRONTEND_DIST / "index.html"
    if dist_index.exists():
        return FileResponse(dist_index)
    return FileResponse(FRONTEND_DIR / "index.html") if (FRONTEND_DIR / "index.html").exists() else {"message": "前端未构建，请进入 frontend 目录执行 npm run build"}


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    """上传 .db 文件，返回 session_id 与表结构。"""
    if not file.filename or not file.filename.lower().endswith((".db", ".sqlite", ".sqlite3")):
        raise HTTPException(status_code=400, detail="仅支持 .db / .sqlite / .sqlite3 文件")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="文件为空")
    try:
        session_id = db.save_upload(content, file.filename)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"保存文件失败: {e}") from e

    try:
        schema = db.get_schema(session_id)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"解析数据库失败: {e}") from e

    with _history_lock:
        _history[session_id].clear()
        _schema_cache[session_id] = schema
        _history[session_id].append(
            {
                "role": "system",
                "content": f"已加载数据库，包含 {schema['table_count']} 张表: "
                + ", ".join(t["name"] for t in schema["tables"]),
            }
        )

    return {
        "session_id": session_id,
        "schema": schema,
        "schema_text": llm.schema_to_text(schema),
    }


@app.get("/api/schema/{session_id}")
def get_schema(session_id: str):
    try:
        return db.get_schema(session_id)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(e)) from e


@app.post("/api/query")
async def query(payload: dict[str, Any]):
    """自然语言查询：生成 SQL -> 执行 -> 分析 -> 返回。"""
    session_id = payload.get("session_id", "")
    question = (payload.get("question") or "").strip()
    if not session_id or not question:
        raise HTTPException(status_code=400, detail="缺少 session_id 或 question")

    schema = _schema_cache.get(session_id)
    if schema is None:
        try:
            schema = db.get_schema(session_id)
            _schema_cache[session_id] = schema
        except FileNotFoundError as e:
            raise HTTPException(status_code=404, detail=str(e)) from e

    schema_text = llm.schema_to_text(schema)

    with _history_lock:
        hist_snapshot = [
            {"role": h["role"], "content": h["content"]}
            for h in _history.get(session_id, [])
            if h["role"] in {"user", "assistant"}
        ]

    # 1) 生成 SQL
    sql_result = llm.generate_sql(question, schema_text, hist_snapshot)
    sql = sql_result.get("sql", "").strip()
    explanation = sql_result.get("explanation", "")

    if not sql:
        with _history_lock:
            _history[session_id].append({"role": "user", "content": question})
            _history[session_id].append(
                {"role": "assistant", "content": explanation or "无法生成 SQL。"}
            )
        return {
            "question": question,
            "sql": "",
            "explanation": explanation,
            "columns": [],
            "rows": [],
            "analysis": {"summary": explanation or "无法生成 SQL。", "findings": [], "suggestions": [], "chart": {"type": "none"}},
            "error": sql_result.get("error"),
        }

    # 2) 执行 SQL
    try:
        result = db.execute_query(session_id, sql)
    except Exception as e:  # noqa: BLE001
        with _history_lock:
            _history[session_id].append({"role": "user", "content": question})
            _history[session_id].append(
                {"role": "assistant", "content": f"SQL 执行失败: {e}\n\nSQL:\n{sql}"}
            )
        return {
            "question": question,
            "sql": sql,
            "explanation": explanation,
            "columns": [],
            "rows": [],
            "analysis": {"summary": f"SQL 执行失败: {e}", "findings": [], "suggestions": [], "chart": {"type": "none"}},
            "error": str(e),
        }

    # 2.5) 文本字段提取后处理：当大模型返回 extract 方案时，
    # 对查询结果的文本列做正则/LLM 提取，生成新的结构化列。
    extract = sql_result.get("extract")
    extracted_columns = []
    if extract:
        result["rows"], result["columns"] = llm.apply_extraction(
            result["rows"], result["columns"], extract
        )
        output_field = extract.get("output_field") or "extracted_value"
        if output_field in result["columns"]:
            extracted_columns.append(output_field)
        # 若正则提取后全部为空，回退到 LLM 提取
        method = extract.get("method")
        if method == "regex" and result["rows"]:
            all_null = all(r.get(output_field) is None for r in result["rows"])
            if all_null:
                fallback = dict(extract)
                fallback["method"] = "llm"
                result["rows"], result["columns"] = llm.apply_extraction(
                    result["rows"], result["columns"], fallback
                )

    # 3) 大模型分析结果
    analysis = llm.analyze_result(
        question=question,
        sql=sql,
        columns=result["columns"],
        rows=result["rows"],
        explanation=explanation,
    )

    # 3.5) 图表兜底：大模型未推荐有效图表时，根据列类型自动推断，
    # 保证有查询结果就有可视化（不依赖大模型可用性）
    chart = analysis.get("chart") if isinstance(analysis, dict) else None
    chart_valid = (
        isinstance(chart, dict)
        and chart.get("type") not in (None, "", "none")
        and chart.get("x_field")
        and chart.get("y_field")
    )
    if not chart_valid and result["rows"]:
        inferred = llm.auto_infer_chart(result["columns"], result["rows"])
        if inferred:
            analysis = analysis or {}
            analysis["chart"] = inferred
            analysis.setdefault("chart_source", "auto_inferred")

    with _history_lock:
        _history[session_id].append({"role": "user", "content": question})
        _history[session_id].append(
            {
                "role": "assistant",
                "content": f"SQL: {sql}\n说明: {explanation}\n结果行数: {result['row_count']}"
                + (f"\n提取列: {', '.join(extracted_columns)}" if extracted_columns else ""),
            }
        )

    return {
        "question": question,
        "sql": sql,
        "explanation": explanation,
        "columns": result["columns"],
        "rows": result["rows"],
        "row_count": result["row_count"],
        "analysis": analysis,
        "extract": extract,
        "extracted_columns": extracted_columns,
    }


@app.post("/api/execute_sql")
def execute_sql(payload: dict[str, Any]):
    """直接执行用户提供的 SQL（仅只读）。"""
    session_id = payload.get("session_id", "")
    sql = (payload.get("sql") or "").strip()
    if not session_id or not sql:
        raise HTTPException(status_code=400, detail="缺少 session_id 或 sql")
    try:
        result = db.execute_query(session_id, sql)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(e)) from e
    return result


@app.post("/api/analyze_field")
def analyze_field(payload: dict[str, Any]):
    """深度分析某个文本字段的内容结构，识别可提取的结构化信息（如分数、日期等）。

    请求体: { session_id, table, column }
    返回: { format, format_description, entities, recommendation, stats }
    """
    session_id = payload.get("session_id", "")
    table = payload.get("table", "")
    column = payload.get("column", "")
    if not session_id or not table or not column:
        raise HTTPException(status_code=400, detail="缺少 session_id / table / column")
    try:
        sample_data = db.sample_field(session_id, table, column, limit=20)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(e)) from e

    analysis = llm.analyze_field_content(table, column, sample_data)
    analysis["stats"] = {
        "total_rows": sample_data["total_rows"],
        "null_count": sample_data["null_count"],
        "null_ratio": sample_data["null_ratio"],
        "avg_length": sample_data["avg_length"],
        "sample_count": sample_data["sample_count"],
    }
    analysis["samples"] = sample_data["samples"][:8]
    return analysis


@app.get("/api/history/{session_id}")
def get_history(session_id: str):
    with _history_lock:
        return {"history": list(_history.get(session_id, []))}


@app.delete("/api/history/{session_id}")
def clear_history(session_id: str):
    with _history_lock:
        _history[session_id].clear()
        schema = _schema_cache.get(session_id)
        if schema:
            _history[session_id].append(
                {
                    "role": "system",
                    "content": f"已加载数据库，包含 {schema['table_count']} 张表: "
                    + ", ".join(t["name"] for t in schema["tables"]),
                }
            )
    return {"ok": True}


# 静态文件：生产模式服务前端 dist 构建产物
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

# 开发模式：直接挂载 frontend 源目录（仅当未构建时）
if not FRONTEND_DIST.exists() and FRONTEND_DIR.exists():
    app.mount("/src", StaticFiles(directory=str(FRONTEND_DIR / "src")), name="src")


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
