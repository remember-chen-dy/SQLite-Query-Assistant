"""大模型集成：基于 OpenAI 兼容接口，支持 OpenAI / DeepSeek / 本地 Ollama。

通过环境变量配置：
- LLM_BASE_URL    API 地址（默认 DeepSeek 官方）
- LLM_API_KEY     API Key（Ollama 可填任意非空字符串）
- LLM_MODEL       模型名（默认 deepseek-chat）
"""
from __future__ import annotations

import json
import os
from typing import Any

from openai import OpenAI


def _config() -> dict[str, str]:
    api_key = os.getenv("LLM_API_KEY", "")
    if not api_key:
        raise RuntimeError(
            "未配置 LLM_API_KEY 环境变量。请在启动前设置：\n"
            "  export LLM_API_KEY=sk-你的key     # OpenAI / DeepSeek\n"
            "  export LLM_API_KEY=ollama         # 本地 Ollama 可填任意非空字符串"
        )
    return {
        "base_url": os.getenv("LLM_BASE_URL", "https://api.deepseek.com"),
        "api_key": api_key,
        "model": os.getenv("LLM_MODEL", "deepseek-chat"),
    }


def _client() -> OpenAI:
    cfg = _config()
    return OpenAI(base_url=cfg["base_url"], api_key=cfg["api_key"])


SYSTEM_PROMPT_SQL = """你是一个 SQLite 数据分析专家。根据用户的中文问题与数据库表结构，生成可在 SQLite 中执行的只读 SQL 查询。

严格规则：
1. 只能生成 SELECT / WITH 语句，禁止 INSERT/UPDATE/DELETE/DROP/ATTACH/PRAGMA 等任何写操作或危险操作。
2. SQL 必须基于给定的表结构，不要臆造表名或字段名。
3. 字段名或表名含特殊字符时使用双引号包裹。
4. 仅输出一个 JSON 对象，不要任何额外文本、不要 markdown 代码块。JSON 结构如下：
   {
     "sql": "<可执行的 SQL>",
     "explanation": "<用中文简要解释该 SQL 做了什么，2-3 句>",
     "extract": null
   }

【关于文本字段中的隐含信息 —— 非常重要】
如果用户询问的信息（如分数、状态、日期、姓名、金额等）不是表中的独立字段，而是藏在某个文本字段（例如 report_content、content、detail、description）内部，你需要：

- 情况 A：若该文本字段内容是 JSON 字符串 → 直接在 SQL 中使用 json_extract 提取，例如：
  SELECT json_extract(report_content, '$.score') AS score FROM reports
  这种情况 extract 字段填 null。

- 情况 B：若该文本字段是模板化/半结构化纯文本（如"本次考核分数：90分"）→ 不要试图用 SQL 字符串函数硬解析，
  而是返回 extract 方案，由后端用正则提取。SQL 只需 SELECT 出原始文本列 + 主键/用户标识列。extract 字段填：
  {
    "column": "report_content",
    "method": "regex",
    "pattern": "<Python 正则表达式，用捕获组括住要提取的值>",
    "group": 1,
    "output_field": "score",
    "output_type": "number"
  }
  其中 output_type 为 "number" 或 "text"，number 时后端会尝试转为数值。

- 情况 C：若文本完全自由、无规律 → 仍返回 extract 方案，method 填 "llm"，column 填文本列名，
  output_field 填目标字段名，pattern/group 留空。后端会逐条用大模型提取。

5. 如果用户问题无法从现有表结构回答，返回 {"sql": "", "explanation": "<原因说明>", "extract": null}。
"""

SYSTEM_PROMPT_ANALYSIS = """你是一个数据分析助手。基于用户问题、执行的 SQL 以及查询结果，用中文给出详细的分析报告。

要求：
1. 先用 1-2 句话概括数据整体情况。
2. 列出关键发现（用要点形式，至少 3 条），包含具体数字。
3. 给出业务建议或数据局限性说明。
4. 如果数据适合可视化，指出推荐的图表类型（bar/line/pie）以及 X/Y 轴字段。
5. 输出为 JSON：{"summary": "...", "findings": ["...","..."], "suggestions": ["..."], "chart": {"type": "bar|line|pie|none", "x_field": "...", "y_field": "...", "title": "..."}}
不要输出 markdown 代码块或额外文字。
"""


def _extract_json(text: str) -> dict[str, Any]:
    """容错地从模型输出中提取 JSON。"""
    text = text.strip()
    # 去除可能的 markdown 代码块
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    # 截取第一个 { 到最后一个 }
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"raw": text}


def generate_sql(question: str, schema_text: str, history: list[dict] | None = None) -> dict[str, Any]:
    """根据问题与表结构生成 SQL。"""
    user_content = f"【数据库表结构】\n{schema_text}\n\n【用户问题】\n{question}\n\n请输出 JSON。"
    messages = [{"role": "system", "content": SYSTEM_PROMPT_SQL}]
    if history:
        # 仅保留最近 4 轮作为上下文
        messages.extend(history[-4:])
    messages.append({"role": "user", "content": user_content})

    cfg = _config()
    try:
        resp = _client().chat.completions.create(
            model=cfg["model"],
            messages=messages,
            temperature=0.1,
        )
        content = resp.choices[0].message.content or ""
        result = _extract_json(content)
        result.setdefault("explanation", "")
        return result
    except Exception as e:  # noqa: BLE001
        return {"sql": "", "explanation": f"调用大模型失败: {e}", "error": str(e)}


def analyze_result(
    question: str,
    sql: str,
    columns: list[str],
    rows: list[dict],
    explanation: str = "",
) -> dict[str, Any]:
    """对查询结果做自然语言分析。"""
    # 限制传入模型的行数，避免超长
    sample_rows = rows[:30]
    data_text = json.dumps(sample_rows, ensure_ascii=False, default=str)
    user_content = (
        f"【用户问题】\n{question}\n\n"
        f"【执行的 SQL】\n{sql}\n\n"
        f"【SQL 说明】\n{explanation}\n\n"
        f"【查询结果列】\n{columns}\n\n"
        f"【查询结果（最多 30 行）】\n{data_text}\n\n"
        f"请输出 JSON 分析报告。"
    )
    cfg = _config()
    try:
        resp = _client().chat.completions.create(
            model=cfg["model"],
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT_ANALYSIS},
                {"role": "user", "content": user_content},
            ],
            temperature=0.3,
        )
        content = resp.choices[0].message.content or ""
        return _extract_json(content)
    except Exception as e:  # noqa: BLE001
        return {"summary": f"分析失败: {e}", "findings": [], "suggestions": [], "chart": {"type": "none"}, "error": str(e)}


def schema_to_text(schema: dict[str, Any]) -> str:
    """把 schema 字典转为给模型看的文本。

    对 TEXT 类型字段，标注平均长度并多给样本行，帮助大模型识别
    文本字段中可能藏着的结构化信息（如分数、状态等）。
    """
    lines: list[str] = []
    for t in schema.get("tables", []):
        col_desc = ", ".join(
            f'{c["name"]} ({c["type"] or "TEXT"}{" PK" if c["pk"] else ""})'
            for c in t["columns"]
        )
        sample = t["sample"]
        sample_text = ""
        if sample:
            # 对每个字段计算样本平均长度，标注长文本字段
            text_cols_long: list[str] = []
            for c in t["columns"]:
                if (c["type"] or "").upper().startswith("TEXT") or not c["type"]:
                    lens = [len(str(r.get(c["name"], "") or "")) for r in sample if r.get(c["name"]) is not None]
                    avg = sum(lens) / len(lens) if lens else 0
                    if avg >= 20:
                        text_cols_long.append(f'{c["name"]}(avg {avg:.0f} chars)')
            long_hint = (
                "\n  [注意: 以下为可能含结构化信息的长文本字段: " + ", ".join(text_cols_long) + "，请关注其内容格式]"
                if text_cols_long
                else ""
            )
            sample_text = long_hint + "\n  示例数据:\n" + "\n".join(
                "    " + json.dumps(_truncate_row(r), ensure_ascii=False, default=str)
                for r in sample[:5]
            )
        lines.append(f'表 {t["name"]} (约 {t["row_count"]} 行): {col_desc}{sample_text}')
    return "\n\n".join(lines)


def _truncate_row(row: dict, max_len: int = 300) -> dict:
    """截断过长的文本值，避免 prompt 超长。"""
    out = {}
    for k, v in row.items():
        if isinstance(v, str) and len(v) > max_len:
            out[k] = v[:max_len] + f"...[+{len(v) - max_len} chars]"
        else:
            out[k] = v
    return out


import re


def apply_extraction(rows: list[dict], columns: list[str], extract: dict | None) -> tuple[list[dict], list[str]]:
    """根据大模型返回的 extract 方案，对查询结果的文本列做提取，生成新列。

    安全性：仅支持 regex（re 模块）与 llm（逐条调大模型）两种方式，
    不执行任意代码。返回增强后的 rows 与 columns。
    """
    if not extract or not isinstance(extract, dict):
        return rows, columns

    column = extract.get("column")
    method = extract.get("method")
    output_field = extract.get("output_field") or "extracted_value"
    output_type = extract.get("output_type", "text")

    if not column:
        return rows, columns

    if method == "regex":
        pattern = extract.get("pattern", "")
        group = int(extract.get("group", 1) or 1)
        try:
            rx = re.compile(pattern)
        except re.error as e:
            # 正则非法，放弃提取
            return rows, columns
        for r in rows:
            text = r.get(column)
            if text is None:
                r[output_field] = None
                continue
            m = rx.search(str(text))
            val = None
            if m:
                try:
                    val = m.group(group)
                except IndexError:
                    val = m.group(0)
            r[output_field] = _cast_value(val, output_type)
    elif method == "llm":
        # 逐条用大模型提取（成本较高，限制条数）
        for r in rows[:200]:
            text = r.get(column)
            if text is None or str(text).strip() == "":
                r[output_field] = None
                continue
            r[output_field] = _llm_extract_single(str(text), output_field, output_type)
        # 超出限制的行补 None
        for r in rows[200:]:
            r[output_field] = None
    else:
        return rows, columns

    if output_field not in columns:
        columns = columns + [output_field]
    return rows, columns


def _cast_value(val, output_type: str):
    if val is None:
        return None
    if output_type == "number":
        try:
            return float(val)
        except (ValueError, TypeError):
            return None
    return val


def _llm_extract_single(text: str, target_field: str, output_type: str):
    """用大模型从单条文本中提取目标字段值。"""
    cfg = _config()
    prompt = (
        f"从下面的文本中提取「{target_field}」的值。"
        f"只输出提取到的值本身，不要任何解释；如果无法提取，输出 __NULL__。\n"
        f"目标值类型: {output_type}\n\n文本:\n{text[:500]}"
    )
    try:
        resp = _client().chat.completions.create(
            model=cfg["model"],
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            max_tokens=50,
        )
        out = (resp.choices[0].message.content or "").strip()
        if out == "__NULL__" or not out:
            return None
        return _cast_value(out, output_type)
    except Exception:  # noqa: BLE001
        return None


FIELD_ANALYSIS_PROMPT = """你是一个数据库字段内容分析专家。用户会给你某个 TEXT 字段的若干采样值，请你分析该字段的内容结构，并识别其中可能藏着的可提取的结构化信息。

请输出 JSON（不要 markdown、不要额外文字），结构如下：
{
  "format": "json | template_text | free_text | mixed",
  "format_description": "<中文描述该字段内容的整体格式特征>",
  "entities": [
    {
      "name": "<可提取的实体名，如 分数/日期/姓名/状态>",
      "extractable": true,
      "method": "json_path | regex | llm",
      "pattern": "<若 method=regex 给出 Python 正则；若 json_path 给出 $.xxx；否则空>",
      "group": 1,
      "output_type": "number | text",
      "confidence": "high | medium | low",
      "example": "<从样本中提取出的示例值>"
    }
  ],
  "recommendation": "<给用户的中文建议：如何提取所需信息>"
}

判断 format 的依据：
- json: 样本以 { 开头，是合法 JSON
- template_text: 有固定模板/分隔符的半结构化文本（如"分数：90"）
- free_text: 完全自由的自然语言
- mixed: 多种格式混杂
"""


def analyze_field_content(table: str, column: str, sample_data: dict) -> dict[str, Any]:
    """对指定字段采样数据做内容结构分析，返回可提取实体清单。"""
    samples = sample_data.get("samples", [])
    if not samples:
        return {
            "format": "empty",
            "format_description": "该字段全为空或无数据",
            "entities": [],
            "recommendation": "字段无内容可分析",
        }
    samples_text = "\n".join(f"[{i+1}] {s[:400]}" for i, s in enumerate(samples[:20]))
    user_content = (
        f"表: {table}\n字段: {column}\n字段类型: {sample_data.get('type')}\n"
        f"总行数: {sample_data.get('total_rows')}，空值比例: {sample_data.get('null_ratio')}\n"
        f"平均长度: {sample_data.get('avg_length')} 字符\n\n"
        f"采样值（共 {len(samples)} 条）:\n{samples_text}\n\n请输出 JSON 分析结果。"
    )
    cfg = _config()
    try:
        resp = _client().chat.completions.create(
            model=cfg["model"],
            messages=[
                {"role": "system", "content": FIELD_ANALYSIS_PROMPT},
                {"role": "user", "content": user_content},
            ],
            temperature=0.1,
        )
        content = resp.choices[0].message.content or ""
        result = _extract_json(content)
        result.setdefault("format", "unknown")
        result.setdefault("entities", [])
        result.setdefault("recommendation", "")
        return result
    except Exception as e:  # noqa: BLE001
        return {
            "format": "error",
            "format_description": f"分析失败: {e}",
            "entities": [],
            "recommendation": "请检查大模型配置",
            "error": str(e),
        }


# ==================== 图表自动推断兜底 ====================

_DATE_KEYWORDS = ("date", "time", "day", "month", "year", "created", "updated", "时间", "日期")
_CATEGORY_KEYWORDS = ("name", "type", "category", "cat", "kind", "status", "level", "group",
                      "city", "product", "dept", "user", "名称", "类型", "类别", "状态", "城市")


def _is_number(v) -> bool:
    """值是否为数字（含数字字符串）。"""
    if v is None:
        return False
    if isinstance(v, (int, float)):
        return True
    try:
        float(str(v).replace(",", "").replace("%", "").strip())
        return True
    except (ValueError, TypeError):
        return False


def _looks_like_date(col_name: str, samples: list) -> bool:
    name = col_name.lower()
    if any(k in name for k in _DATE_KEYWORDS):
        return True
    # 样本像日期：含 - 或 / 分隔的数字
    import re as _re
    date_pat = _re.compile(r"^\d{4}[-/]\d{1,2}[-/]\d{1,2}")
    hit = sum(1 for s in samples if s is not None and date_pat.match(str(s)))
    return hit >= max(1, len(samples) // 2)


def _column_stats(values: list) -> dict:
    """统计一列的值类型分布，用于判断列类型。"""
    non_null = [v for v in values if v is not None and v != ""]
    total = len(values)
    if not non_null:
        return {"kind": "empty", "non_null": 0, "distinct": 0}
    numeric_count = sum(1 for v in non_null if _is_number(v))
    distinct = len(set(str(v) for v in non_null))
    numeric_ratio = numeric_count / len(non_null)
    if numeric_ratio >= 0.8:
        return {"kind": "numeric", "non_null": len(non_null), "distinct": distinct,
                "numeric_ratio": round(numeric_ratio, 2)}
    return {"kind": "text", "non_null": len(non_null), "distinct": distinct,
            "numeric_ratio": round(numeric_ratio, 2)}


def auto_infer_chart(columns: list[str], rows: list[dict]) -> dict | None:
    """根据查询结果的列类型自动推断合适的图表配置。

    规则：
    - 需要至少一个数值列作为 Y 轴
    - 有日期列 + 数值列 → line 折线图
    - 有分类列 + 数值列：
        分类去重数 <= 8 → pie 饼图
        9~30 → bar 柱状图
        > 30 → bar 但取 Top N
    - 只有数值列 → 用行索引做 X，bar
    - 无数值列 → None（无法量化绘图）
    返回 {type, x_field, y_field, title} 或 None
    """
    if not columns or not rows:
        return None

    # 统计每列
    stats: dict[str, dict] = {}
    for c in columns:
        values = [r.get(c) for r in rows]
        stats[c] = _column_stats(values)

    numeric_cols = [c for c in columns if stats[c]["kind"] == "numeric"]
    text_cols = [c for c in columns if stats[c]["kind"] == "text"]
    date_cols = [c for c in columns if _looks_like_date(c, [r.get(c) for r in rows])]

    if not numeric_cols:
        return None  # 无数值列，无法绘图

    # 选 Y 轴：优先选数值列中名称含 量/数/score/amount/count/total/sum 的
    y_pref = None
    for c in numeric_cols:
        cl = c.lower()
        if any(k in cl for k in ("score", "amount", "count", "total", "sum", "price", "qty", "分数", "数量", "金额", "总数")):
            y_pref = c
            break
    y_field = y_pref or numeric_cols[0]

    # 情况 1：有日期列 → line
    if date_cols:
        x_field = date_cols[0]
        return {"type": "line", "x_field": x_field, "y_field": y_field,
                "title": f"{y_field} 随 {x_field} 变化趋势"}

    # 情况 2：有分类列（文本列）
    if text_cols:
        # 选去重数适中且名称像分类的列做 X
        cat_candidates = []
        for c in text_cols:
            st = stats[c]
            # 排除过长的自由文本列（去重数接近行数 = 唯一值太多）
            if st["distinct"] > len(rows) * 0.9 and st["distinct"] > 30:
                continue
            cat_candidates.append((c, st["distinct"]))

        if cat_candidates:
            # 优先选名称含分类关键词的
            kw_match = [(c, d) for c, d in cat_candidates
                        if any(k in c.lower() for k in _CATEGORY_KEYWORDS)]
            pool = kw_match or cat_candidates
            # 选去重数最少的作为最佳分类轴
            pool.sort(key=lambda x: x[1])
            x_field, distinct_count = pool[0]

            if distinct_count <= 8:
                return {"type": "pie", "x_field": x_field, "y_field": y_field,
                        "title": f"按 {x_field} 的 {y_field} 分布"}
            return {"type": "bar", "x_field": x_field, "y_field": y_field,
                    "title": f"各 {x_field} 的 {y_field}"}

    # 情况 3：只有数值列 → 用行号做 X
    if "row_index" not in columns:
        for i, r in enumerate(rows):
            r["row_index"] = i + 1
        columns = columns + ["row_index"]
    return {"type": "bar", "x_field": "row_index", "y_field": y_field,
            "title": f"{y_field} 分布"}
