# SQLite 智能查询助手

上传 `.db` 文件，用中文提问，自动生成 SQL、执行查询、并用 ECharts 可视化 + 大模型分析结果。

## 技术栈
- 后端：Python + FastAPI + SQLite3（只读）+ OpenAI SDK（兼容 OpenAI / DeepSeek / 本地 Ollama）
- 前端：React 18 + Vite + Ant Design 5 + ECharts（深色霓虹主题）
- 大模型：通过 OpenAI 兼容接口，可任选 OpenAI / DeepSeek / Ollama

## 目录结构
```
demo/
├── pyproject.toml              # uv 项目配置（后端依赖）
├── sample.db                   # 示例数据库（orders / customers）
├── backend/
│   ├── main.py                  # FastAPI 主应用（同时服务前端构建产物）
│   ├── llm.py                   # 大模型集成（生成 SQL + 结果分析）
│   └── database.py              # SQLite 只读连接与元数据解析
└── frontend/
    ├── package.json             # 前端依赖
    ├── vite.config.js           # Vite 配置（开发期代理 /api 到后端）
    ├── index.html
    └── src/
        ├── main.jsx             # 入口 + AntD 深色主题配置
        ├── App.jsx              # 主应用（布局 + 状态管理 + API 调用）
        ├── api/index.js         # axios 封装的接口层
        ├── styles/global.css    # 全局深色霓虹样式
        └── components/
            ├── UploadPanel.jsx   # 文件上传区（拖拽 + 接口打通）
            ├── SchemaPanel.jsx   # 表结构展示（可搜索/折叠）
            ├── ResultTable.jsx   # 查询结果表格
            ├── ChartPanel.jsx    # ECharts 图表
            └── HistoryPanel.jsx  # 对话历史
```

## 安装与启动

### 后端（使用 uv）
> 已安装 [uv](https://docs.astral.sh/uv/)（`curl -LsSf https://astral.sh/install_uv.sh | sh`）

```bash
cd demo
uv sync                                  # 安装后端依赖
```

### 前端（使用 npm）
```bash
cd demo/frontend
npm install                              # 安装前端依赖
npm run build                            # 构建生产产物到 dist/
```

### 配置大模型（任选其一）

**DeepSeek（默认）**
```bash
export LLM_BASE_URL=https://api.deepseek.com
export LLM_API_KEY=sk-你的key
export LLM_MODEL=deepseek-chat
```

**OpenAI**
```bash
export LLM_BASE_URL=https://api.openai.com/v1
export LLM_API_KEY=sk-你的key
export LLM_MODEL=gpt-4o-mini
```

**本地 Ollama**（先 `ollama pull qwen2.5:7b`）
```bash
export LLM_BASE_URL=http://localhost:11434/v1
export LLM_API_KEY=ollama
export LLM_MODEL=qwen2.5:7b
```

### 启动

**生产模式（推荐，单端口）**
```bash
cd demo
uv run --directory backend python main.py
# 后端会自动服务 frontend/dist 静态资源
# 浏览器打开 http://localhost:8000
```

**开发模式（前后端分离，热更新）**
```bash
# 终端 1：启动后端
cd demo
uv run --directory backend python main.py

# 终端 2：启动前端 Vite 开发服务器
cd demo/frontend
npm run dev
# 浏览器打开 http://localhost:5173（Vite 会把 /api 请求代理到 8000）
```

## 使用流程
1. 在左侧上传区拖拽或点击上传 `.db` 文件（只读模式，不会修改原文件）
2. 上传成功后，左侧自动展示所有表名、字段类型、PK、前 5 行示例数据
3. 在右侧输入框用中文提问，例如「每个月销售额最高的三个商品」
4. 系统调用大模型生成 SQL → 在只读连接中执行 → 返回 SQL 说明 + AI 分析报告 + ECharts 图表 + 结果表格
5. 左侧「对话历史」保留每次问答记录，可作为上下文连续提问

## 设计特色
- **深色霓虹主题**：青色 / 紫色 / 荧光绿强调色，配合网格背景与发光效果
- **JetBrains Mono + Space Grotesk** 字体组合，终端式专业感
- 卡片底部彩色边、悬浮微交互、脉冲状态指示点
- SQL 代码块荧光绿渲染，分析与建议分区清晰

## 安全设计
- 数据库以 `mode=ro` URI 只读打开，物理上无法写入
- 仅允许 SELECT / WITH / PRAGMA 语句，拒绝任何写操作
- 查询结果自动加 LIMIT，避免超大结果集

## API 一览
| 方法 | 路径 | 说明 |
|------|------|------|
| GET  | `/` | 前端入口（生产模式返回 React 构建产物） |
| POST | `/api/upload` | 上传 .db 文件，返回 session_id 与表结构 |
| GET  | `/api/schema/{session_id}` | 获取表结构 |
| POST | `/api/query` | 自然语言查询（生成 SQL → 执行 → 分析） |
| POST | `/api/execute_sql` | 直接执行只读 SQL |
| GET  | `/api/history/{session_id}` | 获取对话历史 |
| DELETE | `/api/history/{session_id}` | 清空历史 |
