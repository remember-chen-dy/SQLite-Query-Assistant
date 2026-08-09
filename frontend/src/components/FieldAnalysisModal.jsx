import { useEffect, useState } from 'react'
import {
  Modal,
  Spin,
  Tag,
  Typography,
  Empty,
  Alert,
  Descriptions,
  Tooltip,
} from 'antd'
import {
  ExperimentOutlined,
  CheckCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons'

const { Text, Paragraph } = Typography

const FORMAT_META = {
  json: { color: 'var(--neon-cyan)', label: 'JSON' },
  template_text: { color: 'var(--neon-lime)', label: '模板文本' },
  free_text: { color: 'var(--neon-amber)', label: '自由文本' },
  mixed: { color: 'var(--neon-purple)', label: '混合格式' },
  empty: { color: 'var(--text-faint)', label: '空' },
  error: { color: 'var(--neon-coral)', label: '错误' },
  unknown: { color: 'var(--text-dim)', label: '未知' },
}

const METHOD_LABEL = {
  json_path: 'JSON 路径',
  regex: '正则提取',
  llm: '大模型提取',
}

const CONF_COLOR = { high: 'var(--neon-lime)', medium: 'var(--neon-amber)', low: 'var(--neon-coral)' }

/**
 * 字段内容深度分析弹窗
 * 调用 /api/analyze_field 分析文本字段的内容结构与可提取实体
 */
export default function FieldAnalysisModal({ open, sessionId, table, column, onClose }) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !sessionId || !table || !column) return
    let cancelled = false
    setLoading(true)
    setResult(null)
    setError('')
    import('../api')
      .then(({ analyzeField }) => analyzeField(sessionId, table, column))
      .then((data) => {
        if (!cancelled) setResult(data)
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e?.response?.data?.detail || e.message)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, sessionId, table, column])

  const fmt = result?.format || 'unknown'
  const fmtMeta = FORMAT_META[fmt] || FORMAT_META.unknown

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ExperimentOutlined style={{ color: 'var(--neon-cyan)' }} />
          <span style={{ fontFamily: "'Space Grotesk', sans-serif" }}>字段内容分析</span>
          <Tag
            className="font-mono"
            style={{
              color: 'var(--text-dim)',
              borderColor: 'var(--border)',
              fontSize: 11,
              margin: 0,
            }}
          >
            {table}.{column}
          </Tag>
        </div>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width={680}
      styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
    >
      {loading && (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin size="large" />
          <Paragraph style={{ marginTop: 16, color: 'var(--text-dim)', fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
            正在采样并分析字段内容结构...
          </Paragraph>
        </div>
      )}

      {!loading && error && (
        <Alert type="error" showIcon message="分析失败" description={error} />
      )}

      {!loading && !error && result && (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 格式判定 */}
          <div>
            <Text
              className="font-mono"
              style={{ color: 'var(--text-faint)', fontSize: 11, display: 'block', marginBottom: 6 }}
            >
              ▸ 内容格式判定
            </Text>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Tag
                style={{
                  color: fmtMeta.color,
                  borderColor: `color-mix(in srgb, ${fmtMeta.color} 27%, transparent)`,
                  background: `color-mix(in srgb, ${fmtMeta.color} 7%, transparent)`,
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  padding: '2px 10px',
                }}
              >
                {fmtMeta.label}
              </Tag>
              <Text style={{ color: 'var(--text-soft)' }}>{result.format_description}</Text>
            </div>
          </div>

          {/* 统计信息 */}
          {result.stats && (
            <div>
              <Text
                className="font-mono"
                style={{ color: 'var(--text-faint)', fontSize: 11, display: 'block', marginBottom: 6 }}
              >
                ▸ 字段统计
              </Text>
              <Descriptions
                size="small"
                column={3}
                bordered
                contentStyle={{
                  background: 'var(--bg-deeper)',
                  color: 'var(--text-soft)',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                }}
                labelStyle={{
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-dim)',
                  fontSize: 11,
                }}
              >
                <Descriptions.Item label="总行数">{result.stats.total_rows}</Descriptions.Item>
                <Descriptions.Item label="空值数">{result.stats.null_count}</Descriptions.Item>
                <Descriptions.Item label="空值比例">
                  {(result.stats.null_ratio * 100).toFixed(1)}%
                </Descriptions.Item>
                <Descriptions.Item label="平均长度">{result.stats.avg_length} 字符</Descriptions.Item>
                <Descriptions.Item label="采样数">{result.stats.sample_count}</Descriptions.Item>
              </Descriptions>
            </div>
          )}

          {/* 可提取实体 */}
          <div>
            <Text
              className="font-mono"
              style={{ color: 'var(--neon-lime)', fontSize: 11, display: 'block', marginBottom: 8 }}
            >
              ▸ 可提取的结构化信息
            </Text>
            {result.entities?.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {result.entities.map((e, i) => {
                  const confColor = CONF_COLOR[e.confidence] || 'var(--text-dim)'
                  const extractableColor = e.extractable ? 'var(--neon-lime)' : 'var(--text-faint)'
                  return (
                    <div
                      key={i}
                      style={{
                        background: 'var(--bg-deeper)',
                        border: '1px solid var(--border-soft)',
                        borderLeft: `3px solid ${e.extractable ? 'var(--neon-lime)' : 'var(--text-disabled)'}`,
                        borderRadius: 6,
                        padding: '10px 12px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                        <Text className="font-mono" style={{ color: 'var(--text)', fontWeight: 600, fontSize: 13 }}>
                          {e.name}
                        </Text>
                        <Tag
                          style={{
                            color: extractableColor,
                            borderColor: `color-mix(in srgb, ${extractableColor} 27%, transparent)`,
                            background: `color-mix(in srgb, ${extractableColor} 7%, transparent)`,
                            fontSize: 10.5,
                          }}
                        >
                          {e.extractable ? <CheckCircleOutlined /> : <WarningOutlined />}{' '}
                          {e.extractable ? '可提取' : '不可提取'}
                        </Tag>
                        <Tag style={{ color: 'var(--neon-purple)', borderColor: 'color-mix(in srgb, var(--neon-purple) 27%, transparent)', background: 'color-mix(in srgb, var(--neon-purple) 7%, transparent)', fontSize: 10.5 }}>
                          {METHOD_LABEL[e.method] || e.method}
                        </Tag>
                        <Tooltip title="置信度">
                          <Tag style={{ color: confColor, borderColor: `color-mix(in srgb, ${confColor} 27%, transparent)`, background: `color-mix(in srgb, ${confColor} 7%, transparent)`, fontSize: 10.5 }}>
                            {e.confidence}
                          </Tag>
                        </Tooltip>
                        <Tag style={{ color: 'var(--text-dim)', borderColor: 'var(--border)', fontSize: 10.5 }}>
                          {e.output_type}
                        </Tag>
                      </div>
                      {e.pattern && (
                        <div style={{ marginBottom: 4 }}>
                          <Text className="font-mono" style={{ color: 'var(--text-faint)', fontSize: 10.5 }}>提取规则: </Text>
                          <code
                            className="font-mono"
                            style={{
                              color: 'var(--code-text)',
                              background: 'var(--code-bg)',
                              padding: '1px 6px',
                              borderRadius: 4,
                              fontSize: 11,
                              wordBreak: 'break-all',
                            }}
                          >
                            {e.pattern}
                          </code>
                        </div>
                      )}
                      {e.example && (
                        <div>
                          <Text className="font-mono" style={{ color: 'var(--text-faint)', fontSize: 10.5 }}>示例值: </Text>
                          <Text className="font-mono" style={{ color: 'var(--neon-cyan)', fontSize: 11.5 }}>
                            {String(e.example)}
                          </Text>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={<Text style={{ color: 'var(--text-faint)' }}>未识别到可提取的结构化信息</Text>}
              />
            )}
          </div>

          {/* 建议 */}
          {result.recommendation && (
            <Alert
              type="info"
              showIcon
              style={{ background: 'var(--bg-deeper)', border: '1px solid color-mix(in srgb, var(--neon-cyan) 30%, transparent)' }}
              message={<Text style={{ color: 'var(--text-soft)' }}>{result.recommendation}</Text>}
            />
          )}

          {/* 采样示例 */}
          {result.samples?.length > 0 && (
            <div>
              <Text
                className="font-mono"
                style={{ color: 'var(--text-faint)', fontSize: 11, display: 'block', marginBottom: 6 }}
              >
                ▸ 字段内容采样（前 {result.samples.length} 条）
              </Text>
              <div
                className="font-mono"
                style={{
                  background: 'var(--code-bg)',
                  border: '1px solid var(--border-soft)',
                  borderRadius: 6,
                  padding: 10,
                  maxHeight: 180,
                  overflowY: 'auto',
                  fontSize: 11.5,
                  color: 'var(--text-dim)',
                  lineHeight: 1.6,
                }}
              >
                {result.samples.map((s, i) => (
                  <div key={i} style={{ marginBottom: 4, wordBreak: 'break-all' }}>
                    <span style={{ color: 'var(--text-disabled)' }}>[{i + 1}]</span> {String(s).slice(0, 200)}
                    {String(s).length > 200 ? '...' : ''}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
