import { useState } from 'react'
import { Upload, message, Typography } from 'antd'
import { InboxOutlined, DatabaseOutlined } from '@ant-design/icons'
import { uploadDatabase } from '../api'

const { Dragger } = Upload
const { Text } = Typography

/**
 * 文件上传区
 * - 拖拽 / 点击上传 .db / .sqlite / .sqlite3
 * - 调用后端 /api/upload 解析
 * - 通过 onLoaded 把 session_id 与 schema 抛给父组件
 */
export default function UploadPanel({ onLoaded, disabled }) {
  const [loading, setLoading] = useState(false)

  const handleUpload = async (file) => {
    const valid = /\.(db|sqlite|sqlite3)$/i.test(file.name)
    if (!valid) {
      message.error('仅支持 .db / .sqlite / .sqlite3 文件')
      return Upload.LIST_IGNORE
    }
    setLoading(true)
    try {
      const data = await uploadDatabase(file)
      message.success(`已加载数据库：${data.schema.table_count} 张表`)
      onLoaded?.(data)
    } catch (e) {
      const detail = e?.response?.data?.detail || e.message
      message.error(`上传失败：${detail}`)
    } finally {
      setLoading(false)
    }
    // 阻止 antd 默认上传行为
    return Upload.LIST_IGNORE
  }

  return (
    <div className="upload-panel">
      <Dragger
        accept=".db,.sqlite,.sqlite3"
        multiple={false}
        showUploadList={false}
        beforeUpload={handleUpload}
        disabled={disabled || loading}
        className="db-dragger"
      >
        <p className="ant-upload-drag-icon">
          {loading ? (
            <span className="pulse-dot" style={{ width: 14, height: 14 }} />
          ) : (
            <InboxOutlined style={{ fontSize: 44, color: 'var(--neon-cyan)' }} />
          )}
        </p>
        <p className="ant-upload-text" style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 16, fontWeight: 600 }}>
          {loading ? '解析数据库中...' : '拖拽 .db 文件到此处'}
        </p>
        <p className="ant-upload-hint">
          <DatabaseOutlined style={{ marginRight: 6 }} />
          支持 SQLite 数据库 · 仅以只读模式打开，不会修改原文件
        </p>
      </Dragger>

      <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-faint)', fontFamily: "'JetBrains Mono', monospace" }}>
        ACCEPT: *.db | *.sqlite | *.sqlite3 &nbsp;·&nbsp; MODE: READ-ONLY
      </div>
    </div>
  )
}
