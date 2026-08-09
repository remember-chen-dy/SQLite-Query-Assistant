import { useMemo } from 'react'
import { Table, Empty, Typography, Tag } from 'antd'

const { Text } = Typography

/**
 * 查询结果表格
 * - 自动根据列生成配置
 * - NULL 显示为斜体灰色
 * - 数字右对齐
 */
export default function ResultTable({ columns, rows }) {
  const tableColumns = useMemo(() => {
    if (!columns?.length) return []
    return columns.map((c) => {
      const isNumeric = rows?.some(
        (r) => r[c] !== null && r[c] !== undefined && typeof r[c] === 'number'
      )
      return {
        title: <span className="font-mono" style={{ fontSize: 12 }}>{c}</span>,
        dataIndex: c,
        key: c,
        ellipsis: true,
        align: isNumeric ? 'right' : 'left',
        render: (v) => {
          if (v === null || v === undefined) {
            return <span style={{ color: 'var(--text-disabled)', fontStyle: 'italic' }}>NULL</span>
          }
          if (typeof v === 'object') {
            return <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-soft)' }}>{JSON.stringify(v)}</span>
          }
          return (
            <span
              className="font-mono"
              style={{
                fontSize: 12.5,
                color: isNumeric ? 'var(--neon-cyan)' : 'var(--text-soft)',
              }}
            >
              {String(v)}
            </span>
          )
        },
      }
    })
  }, [columns, rows])

  if (!columns?.length) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={<Text style={{ color: 'var(--text-faint)' }}>无结果数据</Text>}
        style={{ padding: 30 }}
      />
    )
  }

  return (
    <div className="result-table-wrap">
      <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Tag color="cyan" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
          {rows.length} ROWS
        </Tag>
        <Tag style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: 'var(--text-dim)' }}>
          {columns.length} COLS
        </Tag>
      </div>
      <Table
        size="small"
        columns={tableColumns}
        dataSource={rows.map((r, i) => ({ ...r, key: i }))}
        pagination={
          rows.length > 50
            ? { pageSize: 50, size: 'small', showTotal: (t) => `共 ${t} 行` }
            : false
        }
        scroll={{ x: 'max-content', y: 480 }}
      />
    </div>
  )
}
