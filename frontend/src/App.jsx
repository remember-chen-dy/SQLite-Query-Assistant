import { useState, useCallback, useEffect } from 'react'
import {
  Layout,
  Input,
  Button,
  Card,
  Typography,
  Space,
  Tag,
  Tooltip,
  Divider,
  Skeleton,
  Alert,
  Collapse,
  Empty,
} from 'antd'
import {
  ThunderboltOutlined,
  DatabaseOutlined,
  HistoryOutlined,
  SendOutlined,
  ReloadOutlined,
  CodeOutlined,
  BulbOutlined,
  BarChartOutlined,
  TableOutlined,
  ExperimentOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons'

import UploadPanel from './components/UploadPanel'
import SchemaPanel from './components/SchemaPanel'
import ResultTable from './components/ResultTable'
import ChartPanel from './components/ChartPanel'
import HistoryPanel from './components/HistoryPanel'
import LandingPage from './components/LandingPage'

import * as api from './api'

const { Header, Sider, Content } = Layout
const { Title, Text, Paragraph } = Typography

const VIEW_KEY = 'app-view' // 'landing' | 'workspace'

const SUGGESTIONS_BY_TABLE = (tableName, cols) => {
  const tips = []
  tips.push(`列出 ${tableName} 的前 10 条记录`)
  const numericCol = cols.find(
    (c) => /int|float|real|num|amount|price|count|total/i.test(c.type || '') ||
          /amount|price|count|total|num|qty|sum/i.test(c.name)
  )
  if (numericCol) {
    tips.push(`按 ${numericCol.name} 降序取前 10`)
    tips.push(`${numericCol.name} 的总和、平均值、最大值、最小值`)
  }
  const dateCol = cols.find((c) => /date|time|day|month|year|created/i.test(c.name))
  if (dateCol) tips.push(`按 ${dateCol.name} 分组统计数量`)
  const catCol = cols.find((c) => /category|cat|type|kind|status/i.test(c.name))
  if (catCol) tips.push(`按 ${catCol.name} 分组统计数量`)
  return tips.slice(0, 4)
}

export default function App({ appTheme, toggleTheme }) {
  const [view, setView] = useState(() => localStorage.getItem(VIEW_KEY) || 'landing')
  const [sessionId, setSessionId] = useState(null)
  const [schema, setSchema] = useState(null)
  const [question, setQuestion] = useState('')
  const [querying, setQuerying] = useState(false)
  const [result, setResult] = useState(null) // { question, sql, explanation, columns, rows, analysis, error }
  const [history, setHistory] = useState([])
  const [clearing, setClearing] = useState(false)
  const [showSQL, setShowSQL] = useState(false)
  const [statusTag, setStatusTag] = useState({ text: '未连接', color: 'var(--text-dim)' })

  const enterWorkspace = useCallback(() => {
    setView('workspace')
    localStorage.setItem(VIEW_KEY, 'workspace')
  }, [])
  const backToLanding = useCallback(() => {
    setView('landing')
    localStorage.setItem(VIEW_KEY, 'landing')
  }, [])

  // 加载对话历史
  const refreshHistory = useCallback(async (sid) => {
    if (!sid) return
    try {
      const h = await api.getHistory(sid)
      setHistory(h || [])
    } catch (e) {
      // 静默
    }
  }, [])

  // 上传成功回调
  const handleLoaded = useCallback(
    (data) => {
      setSessionId(data.session_id)
      setSchema(data.schema)
      setResult(null)
      setQuestion('')
      setStatusTag({ text: `已连接 · ${data.schema.table_count} 表`, color: 'var(--neon-lime)' })
      refreshHistory(data.session_id)
    },
    [refreshHistory]
  )

  // 提交自然语言查询
  const handleAsk = useCallback(async () => {
    const q = question.trim()
    if (!q || !sessionId) return
    setQuerying(true)
    setShowSQL(false)
    setResult(null)
    setStatusTag({ text: '思考中...', color: 'var(--neon-amber)' })
    try {
      const data = await api.queryNL(sessionId, q)
      setResult(data)
      if (data.error) {
        setStatusTag({ text: '查询完成（含错误）', color: 'var(--neon-amber)' })
      } else {
        setStatusTag({ text: `已连接 · ${schema?.table_count || 0} 表`, color: 'var(--neon-lime)' })
      }
      refreshHistory(sessionId)
    } catch (e) {
      const detail = e?.response?.data?.detail || e.message
      setResult({
        question: q,
        sql: '',
        explanation: '',
        columns: [],
        rows: [],
        analysis: null,
        error: detail,
      })
      setStatusTag({ text: '查询失败', color: 'var(--neon-coral)' })
    } finally {
      setQuerying(false)
    }
  }, [question, sessionId, schema, refreshHistory])

  // 清空历史
  const handleClearHistory = useCallback(async () => {
    if (!sessionId) return
    setClearing(true)
    try {
      await api.clearHistory(sessionId)
      await refreshHistory(sessionId)
    } finally {
      setClearing(false)
    }
  }, [sessionId, refreshHistory])

  // 快捷问题
  const suggestions = (() => {
    if (!schema?.tables?.length) return []
    const first = schema.tables[0]
    return SUGGESTIONS_BY_TABLE(first.name, first.columns)
  })()

  // 键盘快捷键 Cmd/Ctrl+Enter 提交
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !querying) {
        e.preventDefault()
        handleAsk()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleAsk, querying])

  // 落地页：放在所有 hooks 之后，避免违反 Hooks 规则
  if (view === 'landing') {
    return (
      <LandingPage
        onEnter={enterWorkspace}
        theme={appTheme}
        onToggleTheme={toggleTheme}
      />
    )
  }

  return (
    <Layout className="app-workspace">
      <Header
        className="app-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-deeper)',
          borderBottom: '1px solid var(--border-soft)',
          padding: '0 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, var(--neon-cyan) 0%, var(--neon-purple) 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, color: 'var(--bg-base)', fontWeight: 700,
              boxShadow: '0 0 20px color-mix(in srgb, var(--neon-cyan) 30%, transparent)',
            }}
          >
            <DatabaseOutlined />
          </div>
          <div>
            <Title level={5} style={{ margin: 0, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--text)' }}>
              SQLite 智能查询助手
            </Title>
            <Text style={{ fontSize: 11, color: 'var(--text-faint)', fontFamily: "'JetBrains Mono', monospace" }}>
              NL → SQL → CHART · POWERED BY LLM
            </Text>
          </div>
        </div>
        <Space>
          <span className="pulse-dot" style={{ background: statusTag.color, boxShadow: `0 0 8px ${statusTag.color}` }} />
          <Tag
            style={{
              color: statusTag.color,
              borderColor: `color-mix(in srgb, ${statusTag.color} 27%, transparent)`,
              background: `color-mix(in srgb, ${statusTag.color} 7%, transparent)`,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
            }}
          >
            {statusTag.text}
          </Tag>
          <button className="theme-toggle" onClick={toggleTheme} title="切换主题" style={{ marginLeft: 8 }}>
            {appTheme === 'dark' ? '☀️' : '🌙'}
          </button>
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={backToLanding} title="返回首页">
            首页
          </Button>
        </Space>
      </Header>

      <Layout style={{ height: 'calc(100vh - 64px)' }}>
        {/* 左侧侧栏 */}
        <Sider
          width={360}
          theme={appTheme}
          style={{
            background: 'var(--bg-deeper)',
            borderRight: '1px solid var(--border-soft)',
            overflow: 'auto',
            padding: 16,
          }}
        >
          <Card
            size="small"
            className="accent-card"
            title={
              <Space size={6}>
                <DatabaseOutlined style={{ color: 'var(--neon-cyan)' }} />
                <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>数据库上传</span>
              </Space>
            }
            styles={{ body: { padding: 14 } }}
            style={{ marginBottom: 14 }}
          >
            <UploadPanel onLoaded={handleLoaded} disabled={querying} />
          </Card>

          {schema && (
            <Card
              size="small"
              className="accent-card fade-in"
              title={
                <Space size={6}>
                  <TableOutlined style={{ color: 'var(--neon-purple)' }} />
                  <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>表结构</span>
                  <Tag style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: 'var(--text-dim)' }}>
                    {schema.table_count} tables
                  </Tag>
                </Space>
              }
              styles={{ body: { padding: 12 } }}
              style={{ marginBottom: 14 }}
            >
              <SchemaPanel schema={schema} sessionId={sessionId} />
            </Card>
          )}

          {sessionId && (
            <Card
              size="small"
              className="accent-card fade-in"
              title={
                <Space size={6}>
                  <HistoryOutlined style={{ color: 'var(--neon-amber)' }} />
                  <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>对话历史</span>
                </Space>
              }
              styles={{ body: { padding: 12 } }}
            >
              <HistoryPanel history={history} onClear={handleClearHistory} loading={clearing} />
            </Card>
          )}
        </Sider>

        {/* 右侧主内容 */}
        <Content style={{ overflow: 'auto', padding: 16 }}>
          <Card
            className="accent-card"
            styles={{ body: { padding: 18 } }}
            style={{ marginBottom: 14 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <ThunderboltOutlined style={{ color: 'var(--neon-cyan)', fontSize: 18 }} />
              <Title level={5} style={{ margin: 0, fontFamily: "'Space Grotesk', sans-serif" }}>
                自然语言查询
              </Title>
              <Text style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-faint)', fontFamily: "'JetBrains Mono', monospace" }}>
                ⌘ + ENTER 提交
              </Text>
            </div>

            <Input.TextArea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={sessionId ? '用中文提问，例如：每个月销售额最高的三个商品是什么？' : '请先上传数据库...'}
              autoSize={{ minRows: 2, maxRows: 5 }}
              disabled={!sessionId || querying}
              style={{ fontFamily: "'Jost', sans-serif", fontSize: 14 }}
              onPressEnter={(e) => {
                if (e.metaKey || e.ctrlKey) return
              }}
            />

            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {suggestions.map((s) => (
                <Tag
                  key={s}
                  className="hover-lift"
                  style={{
                    cursor: sessionId && !querying ? 'pointer' : 'not-allowed',
                    background: 'var(--bg-deeper)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-dim)',
                    fontFamily: "'Jost', sans-serif",
                    fontSize: 12,
                    padding: '3px 10px',
                    opacity: sessionId && !querying ? 1 : 0.5,
                  }}
                  onClick={() => sessionId && !querying && setQuestion(s)}
                >
                  <BulbOutlined style={{ marginRight: 4, color: 'var(--neon-amber)' }} />
                  {s}
                </Tag>
              ))}
            </div>

            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={handleAsk}
                loading={querying}
                disabled={!sessionId || !question.trim()}
                className="neon-glow"
              >
                提问
              </Button>
            </div>
          </Card>

          {/* 结果区 */}
          {querying && (
            <Card style={{ marginBottom: 14 }}>
              <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
          )}

          {!querying && result && (
            <div className="fade-in">
              {/* 问题回显 */}
              <Card size="small" style={{ marginBottom: 14, borderLeft: '3px solid var(--neon-cyan)' }}>
                <Text style={{ color: 'var(--text-dim)', fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }}>
                  ▸ QUESTION
                </Text>
                <Paragraph style={{ margin: '4px 0 0', color: 'var(--text)', fontSize: 14 }}>
                  {result.question}
                </Paragraph>
              </Card>

              {result.error && !result.rows?.length && (
                <Alert
                  type="error"
                  showIcon
                  message="查询失败"
                  description={result.error}
                  style={{ marginBottom: 14, background: 'color-mix(in srgb, var(--neon-coral) 8%, var(--bg-panel))', border: '1px solid color-mix(in srgb, var(--neon-coral) 35%, transparent)' }}
                />
              )}

              {/* SQL 与说明 */}
              {result.sql && (
                <Card
                  size="small"
                  className="accent-card"
                  style={{ marginBottom: 14 }}
                  title={
                    <Space size={6}>
                      <CodeOutlined style={{ color: 'var(--neon-lime)' }} />
                      <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>生成的 SQL</span>
                      <Tag style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: 'var(--neon-lime)', borderColor: 'color-mix(in srgb, var(--neon-lime) 27%, transparent)', background: 'color-mix(in srgb, var(--neon-lime) 7%, transparent)' }}>
                        READ-ONLY
                      </Tag>
                    </Space>
                  }
                  extra={
                    <Button size="small" type="text" onClick={() => setShowSQL(!showSQL)} style={{ color: 'var(--text-dim)' }}>
                      {showSQL ? '收起' : '展开'}
                    </Button>
                  }
                  styles={{ body: { padding: showSQL ? 14 : 0 } }}
                >
                  {showSQL && (
                    <div className="fade-in">
                      <pre className="code-block">{result.sql}</pre>
                      {result.explanation && (
                        <div style={{ marginTop: 10, color: 'var(--text-dim)', fontSize: 12.5, lineHeight: 1.6 }}>
                          <BulbOutlined style={{ marginRight: 6, color: 'var(--neon-amber)' }} />
                          {result.explanation}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              )}

              {/* 文本提取提示：当分数等信息藏在文本字段中时展示 */}
              {result.extract && result.extracted_columns?.length > 0 && (
                <Card
                  size="small"
                  className="fade-in"
                  style={{ marginBottom: 14, borderLeft: '3px solid var(--neon-purple)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <ExperimentOutlined style={{ color: 'var(--neon-purple)' }} />
                    <Text style={{ color: 'var(--text)', fontSize: 13 }}>
                      已从文本字段自动提取结构化信息
                    </Text>
                    <Tag
                      className="font-mono"
                      style={{ color: 'var(--neon-purple)', borderColor: 'color-mix(in srgb, var(--neon-purple) 27%, transparent)', background: 'color-mix(in srgb, var(--neon-purple) 7%, transparent)', fontSize: 11 }}
                    >
                      源列: {result.extract.column}
                    </Tag>
                    <span style={{ color: 'var(--text-faint)', fontSize: 11 }}>→</span>
                    {result.extracted_columns.map((c) => (
                      <Tag
                        key={c}
                        className="font-mono"
                        style={{ color: 'var(--neon-lime)', borderColor: 'color-mix(in srgb, var(--neon-lime) 27%, transparent)', background: 'color-mix(in srgb, var(--neon-lime) 7%, transparent)', fontSize: 11 }}
                      >
                        + {c}
                      </Tag>
                    ))}
                    <Tag
                      className="font-mono"
                      style={{ color: 'var(--text-dim)', borderColor: 'var(--border)', fontSize: 10.5, marginLeft: 'auto' }}
                    >
                      方法: {result.extract.method === 'regex' ? '正则提取' : result.extract.method === 'llm' ? '大模型提取' : result.extract.method}
                    </Tag>
                  </div>
                  {result.extract.pattern && (
                    <div style={{ marginTop: 8 }}>
                      <Text className="font-mono" style={{ color: 'var(--text-faint)', fontSize: 10.5 }}>提取规则: </Text>
                      <code
                        className="font-mono"
                        style={{ color: 'var(--code-text)', background: 'var(--code-bg)', padding: '1px 6px', borderRadius: 4, fontSize: 11, wordBreak: 'break-all' }}
                      >
                        {result.extract.pattern}
                      </code>
                    </div>
                  )}
                </Card>
              )}

              {/* 分析报告 */}
              {result.analysis && (
                <Card
                  size="small"
                  className="accent-card"
                  style={{ marginBottom: 14 }}
                  title={
                    <Space size={6}>
                      <BulbOutlined style={{ color: 'var(--neon-amber)' }} />
                      <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>AI 分析报告</span>
                    </Space>
                  }
                  styles={{ body: { padding: 14 } }}
                >
                  <AnalysisView analysis={result.analysis} />
                </Card>
              )}

              {/* 图表 */}
              {result.rows?.length > 0 && (
                <Card
                  size="small"
                  className="accent-card"
                  style={{ marginBottom: 14 }}
                  title={
                    <Space size={6}>
                      <BarChartOutlined style={{ color: 'var(--neon-purple)' }} />
                      <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>可视化图表</span>
                    </Space>
                  }
                  styles={{ body: { padding: 12 } }}
                >
                  <ChartPanel chart={result.analysis?.chart} columns={result.columns} rows={result.rows} />
                </Card>
              )}

              {/* 结果表格 */}
              {result.rows?.length > 0 && (
                <Card
                  size="small"
                  className="accent-card"
                  title={
                    <Space size={6}>
                      <TableOutlined style={{ color: 'var(--neon-cyan)' }} />
                      <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>查询结果</span>
                    </Space>
                  }
                  styles={{ body: { padding: 14 } }}
                >
                  <ResultTable columns={result.columns} rows={result.rows} />
                </Card>
              )}
            </div>
          )}

          {/* 空状态 */}
          {!querying && !result && sessionId && (
            <Card>
              <Empty
                description={
                  <Text style={{ color: 'var(--text-faint)' }}>
                    输入中文问题，开始探索你的数据
                  </Text>
                }
                style={{ padding: 50 }}
              />
            </Card>
          )}

          {!sessionId && (
            <Card className="fade-in">
              <div style={{ textAlign: 'center', padding: 40 }}>
                <div
                  style={{
                    fontSize: 48,
                    marginBottom: 16,
                    background: 'linear-gradient(135deg, var(--neon-cyan) 0%, var(--neon-purple) 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  <DatabaseOutlined />
                </div>
                <Title level={4} style={{ fontFamily: "'Space Grotesk', sans-serif", marginBottom: 8, color: 'var(--text)' }}>
                  开始你的数据探索之旅
                </Title>
                <Paragraph style={{ color: 'var(--text-dim)', maxWidth: 460, margin: '0 auto', lineHeight: 1.7 }}>
                  上传 SQLite 数据库文件，系统将以只读模式解析所有表结构与示例数据。
                  用自然语言提问，大模型自动生成 SQL、执行查询，并返回数据表格、可视化图表与详细分析报告。
                </Paragraph>
                <Divider style={{ borderColor: 'var(--border-soft)', maxWidth: 320, margin: '20px auto' }} />
                <Space split={<Divider type="vertical" style={{ borderColor: 'var(--border)' }} />}>
                  <Space size={4}>
                    <DatabaseOutlined style={{ color: 'var(--neon-cyan)' }} />
                    <Text style={{ color: 'var(--text-dim)', fontSize: 12 }}>上传 .db</Text>
                  </Space>
                  <Space size={4}>
                    <ThunderboltOutlined style={{ color: 'var(--neon-amber)' }} />
                    <Text style={{ color: 'var(--text-dim)', fontSize: 12 }}>中文提问</Text>
                  </Space>
                  <Space size={4}>
                    <BarChartOutlined style={{ color: 'var(--neon-purple)' }} />
                    <Text style={{ color: 'var(--text-dim)', fontSize: 12 }}>图表分析</Text>
                  </Space>
                </Space>
              </div>
            </Card>
          )}
        </Content>
      </Layout>
    </Layout>
  )
}

/* 分析报告渲染 */
function AnalysisView({ analysis }) {
  if (!analysis) return null
  if (analysis.error) {
    return (
      <Alert
        type="warning"
        showIcon
        message={analysis.summary || analysis.error}
        style={{ background: 'color-mix(in srgb, var(--neon-amber) 8%, var(--bg-panel))', border: '1px solid color-mix(in srgb, var(--neon-amber) 35%, transparent)' }}
      />
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {analysis.summary && (
        <div
          style={{
            background: 'var(--bg-deeper)',
            borderLeft: '3px solid var(--neon-cyan)',
            padding: '10px 14px',
            borderRadius: 6,
            fontSize: 13.5,
            lineHeight: 1.7,
            color: 'var(--text)',
          }}
        >
          <Text style={{ color: 'var(--neon-cyan)', fontFamily: "'JetBrains Mono', monospace", fontSize: 11, display: 'block', marginBottom: 4 }}>
            ▸ SUMMARY
          </Text>
          {analysis.summary}
        </div>
      )}
      {analysis.findings?.length > 0 && (
        <div>
          <Text style={{ color: 'var(--neon-lime)', fontFamily: "'JetBrains Mono', monospace", fontSize: 11, display: 'block', marginBottom: 6 }}>
            ▸ KEY FINDINGS
          </Text>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text)', fontSize: 13, lineHeight: 1.7 }}>
            {analysis.findings.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {analysis.suggestions?.length > 0 && (
        <div>
          <Text style={{ color: 'var(--neon-amber)', fontFamily: "'JetBrains Mono', monospace", fontSize: 11, display: 'block', marginBottom: 6 }}>
            ▸ SUGGESTIONS
          </Text>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-dim)', fontSize: 13, lineHeight: 1.7 }}>
            {analysis.suggestions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
