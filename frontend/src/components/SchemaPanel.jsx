import { useMemo, useState } from 'react'
import { Collapse, Input, Tag, Empty, Typography, Table, Button, Tooltip } from 'antd'
import {
  SearchOutlined,
  TableOutlined,
  KeyOutlined,
  ExperimentOutlined,
} from '@ant-design/icons'
import FieldAnalysisModal from './FieldAnalysisModal'

const { Text } = Typography

const TYPE_COLOR = {
  INTEGER: 'var(--neon-cyan)',
  TEXT: 'var(--neon-purple)',
  REAL: 'var(--neon-lime)',
  BLOB: 'var(--neon-amber)',
  NUMERIC: 'var(--neon-pink)',
}

function pickTypeColor(type) {
  if (!type) return 'var(--text-dim)'
  const t = type.toUpperCase()
  for (const k of Object.keys(TYPE_COLOR)) {
    if (t.includes(k)) return TYPE_COLOR[k]
  }
  return 'var(--text-dim)'
}

function isTextColumn(col) {
  const t = (col.type || '').toUpperCase()
  return t === 'TEXT' || t === '' || t === 'BLOB' || t.includes('CHAR') || t.includes('CLOB')
}

/**
 * 表结构展示：可搜索 + 可折叠，每张表展示字段、类型、PK、示例数据
 * 对 TEXT 字段提供"分析内容"入口，深度解析字段内容结构
 */
export default function SchemaPanel({ schema, sessionId }) {
  const [keyword, setKeyword] = useState('')
  const [analysisTarget, setAnalysisTarget] = useState(null) // { table, column }

  const filtered = useMemo(() => {
    if (!schema?.tables) return []
    const kw = keyword.trim().toLowerCase()
    if (!kw) return schema.tables
    return schema.tables.filter((t) => t.name.toLowerCase().includes(kw))
  }, [schema, keyword])

  if (!schema || !schema.tables?.length) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={<Text style={{ color: 'var(--text-faint)' }}>上传数据库后显示表结构</Text>}
        style={{ padding: '20px 0' }}
      />
    )
  }

  const items = filtered.map((t) => {
    const columns = [
      {
        title: '#',
        width: 44,
        render: (_, __, i) => <span className="font-mono" style={{ color: 'var(--text-faint)' }}>{i + 1}</span>,
      },
      {
        title: '字段名',
        dataIndex: 'name',
        render: (v, r) => (
          <span className="font-mono" style={{ color: 'var(--text)' }}>
            {v}
            {r.pk && (
              <Tag color="gold" style={{ marginLeft: 6, padding: '0 4px', fontSize: 10, lineHeight: '16px' }}>
                <KeyOutlined /> PK
              </Tag>
            )}
          </span>
        ),
      },
      {
        title: '类型',
        dataIndex: 'type',
        width: 110,
        render: (v) => {
          const c = pickTypeColor(v)
          return (
            <Tag
              style={{
                color: c,
                borderColor: `color-mix(in srgb, ${c} 27%, transparent)`,
                background: `color-mix(in srgb, ${c} 7%, transparent)`,
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 11,
              }}
            >
              {v || 'TEXT'}
            </Tag>
          )
        },
      },
      {
        title: '操作',
        width: 90,
        render: (_, r) =>
          isTextColumn(r) ? (
            <Tooltip title="深度分析该字段内容，识别可提取的结构化信息（如分数、日期等）">
              <Button
                size="small"
                type="text"
                icon={<ExperimentOutlined />}
                onClick={(e) => {
                  e.stopPropagation()
                  setAnalysisTarget({ table: t.name, column: r.name })
                }}
                style={{ color: 'var(--neon-cyan)', fontSize: 11 }}
                disabled={!sessionId}
              >
                分析
              </Button>
            </Tooltip>
          ) : (
            <span style={{ color: 'var(--text-disabled)', fontSize: 10 }}>—</span>
          ),
      },
      {
        title: '非空',
        dataIndex: 'notnull',
        width: 60,
        render: (v) =>
          v ? <Tag color="default" style={{ fontSize: 10 }}>NN</Tag> : <span style={{ color: 'var(--text-disabled)' }}>-</span>,
      },
    ]

    const sampleColumns = t.sample?.[0]
      ? Object.keys(t.sample[0]).map((k) => ({
          title: <span className="font-mono" style={{ color: 'var(--text-dim)', fontSize: 11 }}>{k}</span>,
          dataIndex: k,
          ellipsis: true,
          render: (v) =>
            v === null || v === undefined ? (
              <span style={{ color: 'var(--text-disabled)', fontStyle: 'italic' }}>NULL</span>
            ) : (
              <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-soft)' }}>{String(v).slice(0, 80)}{String(v).length > 80 ? '...' : ''}</span>
            ),
        }))
      : []

    return {
      key: t.name,
      label: (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
          <TableOutlined style={{ color: 'var(--neon-cyan)' }} />
          <span className="font-mono" style={{ fontWeight: 600, color: 'var(--text)' }}>{t.name}</span>
          <Tag
            style={{
              marginLeft: 'auto',
              color: 'var(--neon-lime)',
              borderColor: 'color-mix(in srgb, var(--neon-lime) 27%, transparent)',
              background: 'color-mix(in srgb, var(--neon-lime) 7%, transparent)',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 10.5,
            }}
          >
            {t.row_count ?? '?'} rows
          </Tag>
          <Tag style={{ color: 'var(--text-dim)', borderColor: 'var(--border)', fontSize: 10.5 }}>
            {t.columns.length} cols
          </Tag>
        </div>
      ),
      children: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Table
            size="small"
            pagination={false}
            columns={columns}
            dataSource={t.columns.map((c, i) => ({ ...c, key: i }))}
          />
          {t.sample?.length > 0 && (
            <div>
              <Text
                className="font-mono"
                style={{ color: 'var(--text-faint)', fontSize: 11, display: 'block', marginBottom: 6 }}
              >
                ▸ 示例数据（前 {t.sample.length} 行）
              </Text>
              <Table
                size="small"
                pagination={false}
                scroll={{ x: 'max-content' }}
                columns={sampleColumns}
                dataSource={t.sample.map((r, i) => ({ ...r, key: i }))}
              />
            </div>
          )}
        </div>
      ),
    }
  })

  return (
    <div className="schema-panel">
      <Input
        allowClear
        placeholder="搜索表名..."
        prefix={<SearchOutlined style={{ color: 'var(--text-faint)' }} />}
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        style={{ marginBottom: 12 }}
      />
      <Collapse
        accordion={false}
        items={items}
        bordered={false}
        className="schema-collapse"
        defaultActiveKey={filtered[0]?.name ? [filtered[0].name] : []}
      />

      <FieldAnalysisModal
        open={!!analysisTarget}
        sessionId={sessionId}
        table={analysisTarget?.table}
        column={analysisTarget?.column}
        onClose={() => setAnalysisTarget(null)}
      />
    </div>
  )
}
