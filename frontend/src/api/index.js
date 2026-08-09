import axios from 'axios'

const http = axios.create({
  baseURL: '/api',
  timeout: 120000,
})

// 上传 .db 文件，返回 session_id 与表结构
export async function uploadDatabase(file) {
  const fd = new FormData()
  fd.append('file', file)
  const { data } = await http.post('/upload', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

// 获取表结构
export async function getSchema(sessionId) {
  const { data } = await http.get(`/schema/${sessionId}`)
  return data
}

// 自然语言查询（生成 SQL -> 执行 -> 分析）
export async function queryNL(sessionId, question) {
  const { data } = await http.post('/query', { session_id: sessionId, question })
  return data
}

// 直接执行只读 SQL
export async function executeSQL(sessionId, sql) {
  const { data } = await http.post('/execute_sql', { session_id: sessionId, sql })
  return data
}

// 深度分析某个文本字段的内容结构
export async function analyzeField(sessionId, table, column) {
  const { data } = await http.post('/analyze_field', {
    session_id: sessionId,
    table,
    column,
  })
  return data
}

// 获取对话历史
export async function getHistory(sessionId) {
  const { data } = await http.get(`/history/${sessionId}`)
  return data.history
}

// 清空对话历史
export async function clearHistory(sessionId) {
  const { data } = await http.delete(`/history/${sessionId}`)
  return data
}
