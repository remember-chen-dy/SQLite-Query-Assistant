import { useEffect, useRef } from 'react'
import { Tag, Typography, Empty, Button } from 'antd'
import { DeleteOutlined, UserOutlined, RobotOutlined } from '@ant-design/icons'

const { Text } = Typography

const ROLE_META = {
  user: { icon: <UserOutlined />, color: 'var(--neon-cyan)', label: 'YOU' },
  assistant: { icon: <RobotOutlined />, color: 'var(--neon-lime)', label: 'AI' },
  system: { icon: <RobotOutlined />, color: 'var(--neon-amber)', label: 'SYS' },
}

/**
 * 对话历史列表
 */
export default function HistoryPanel({ history, onClear, loading }) {
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [history])

  if (!history?.length) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={<Text style={{ color: 'var(--text-faint)' }}>暂无对话记录</Text>}
        style={{ padding: 20 }}
      />
    )
  }

  const meta = ROLE_META

  return (
    <div className="history-wrap">
      <div className="history-list">
        {history.map((h, i) => {
          const m = meta[h.role] || meta.system
          return (
            <div key={i} className={`history-item role-${h.role}`} style={{ animationDelay: `${i * 30}ms` }}>
              <div className="h-role">
                <span style={{ color: m.color }}>{m.icon}</span>
                <Tag
                  style={{
                    color: m.color,
                    borderColor: `color-mix(in srgb, ${m.color} 27%, transparent)`,
                    background: `color-mix(in srgb, ${m.color} 7%, transparent)`,
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: 10,
                    padding: '0 5px',
                    lineHeight: '16px',
                    margin: 0,
                  }}
                >
                  {m.label}
                </Tag>
              </div>
              <div className="h-content">{h.content}</div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>

      {onClear && (
        <Button
          size="small"
          type="text"
          icon={<DeleteOutlined />}
          onClick={onClear}
          loading={loading}
          style={{ color: 'var(--text-dim)', marginTop: 8 }}
        >
          清空历史
        </Button>
      )}

      <style>{`
        .history-wrap { display: flex; flex-direction: column; }
        .history-list {
          max-height: 360px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding-right: 4px;
        }
        .history-item {
          border-radius: 6px;
          padding: 7px 10px;
          animation: fadeIn 0.3s ease both;
        }
        .history-item.role-user { border-left: 2px solid var(--neon-cyan); }
        .history-item.role-assistant { border-left: 2px solid var(--neon-lime); }
        .history-item.role-system { border-left: 2px solid var(--neon-amber); }
        .h-role {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 3px;
        }
        .h-content {
          font-size: 12px;
          white-space: pre-wrap;
          word-break: break-word;
          line-height: 1.55;
          font-family: 'JetBrains Mono', monospace;
        }
      `}</style>
    </div>
  )
}
