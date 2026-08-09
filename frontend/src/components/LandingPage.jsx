import { Button, Typography, Space } from 'antd'
import {
  DatabaseOutlined,
  ThunderboltOutlined,
  BarChartOutlined,
  ExperimentOutlined,
  CodeOutlined,
  SafetyCertificateOutlined,
  ArrowRightOutlined,
  GithubOutlined,
} from '@ant-design/icons'

const { Text } = Typography

const FEATURES = [
  {
    icon: <DatabaseOutlined />,
    title: '只读安全接入',
    desc: '拖拽上传 .db 文件，系统以 SQLite 只读模式打开，物理上无法修改原文件。仅允许 SELECT/WITH 语句，自动拦截任何写操作。',
    accent: 'var(--neon-cyan)',
  },
  {
    icon: <ExperimentOutlined />,
    title: '字段内容深度解析',
    desc: '自动采样分析文本字段内容结构，识别藏在自由文本里的分数、日期、状态等隐含信息，支持正则/JSON/大模型三种提取方式。',
    accent: 'var(--neon-purple)',
  },
  {
    icon: <ThunderboltOutlined />,
    title: '自然语言生成 SQL',
    desc: '用中文提问，大模型结合表结构自动生成只读 SQL 并执行。保留对话上下文，支持连续追问，无需懂 SQL 即可探索数据。',
    accent: 'var(--neon-amber)',
  },
  {
    icon: <BarChartOutlined />,
    title: '智能可视化图表',
    desc: '查询结果自动推断最佳图表类型——日期趋势用折线、分类占比用饼图、数值对比用柱状，ECharts 渲染深色霓虹风格图表。',
    accent: 'var(--neon-lime)',
  },
  {
    icon: <CodeOutlined />,
    title: 'SQL 透明可审阅',
    desc: '每条查询都展示生成的 SQL 与中文解释，可随时展开审阅。理解大模型的思路，结果可复现、可验证、可追溯。',
    accent: 'var(--neon-pink)',
  },
  {
    icon: <SafetyCertificateOutlined />,
    title: '多模型灵活接入',
    desc: '兼容 OpenAI / DeepSeek / 本地 Ollama，通过环境变量一键切换。图表推断有兜底逻辑，大模型不可用时也能出图。',
    accent: 'var(--neon-coral)',
  },
]

const STEPS = [
  { title: '上传数据库', desc: '拖拽 .db / .sqlite 文件到上传区，系统自动解析所有表名、字段类型、主键与前 5 行示例数据。' },
  { title: '中文提问', desc: '在输入框用自然语言描述你想知道的信息，例如「每个月销售额最高的三个商品是什么」。' },
  { title: '自动生成与执行', desc: '大模型生成只读 SQL，后端在只读连接中执行。文本字段中的隐含信息会被自动提取为结构化列。' },
  { title: '查看结果', desc: '获得 SQL 说明、AI 分析报告、可视化图表与数据表格，对话历史保留可连续追问。' },
]

/**
 * 落地页：产品介绍 + 核心特性 + 使用流程 + CTA
 */
export default function LandingPage({ onEnter, theme, onToggleTheme }) {
  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="landing-page">
      {/* 顶部导航 */}
      <nav className="landing-nav">
        <div className="nav-brand">
          <div className="nav-logo">
            <DatabaseOutlined />
          </div>
          <span>SQLite 智能查询助手</span>
        </div>
        <div className="nav-links">
          <a className="nav-link" onClick={() => scrollTo('features')}>特性</a>
          <a className="nav-link" onClick={() => scrollTo('workflow')}>流程</a>
          <a className="nav-link" onClick={() => scrollTo('tech')}>技术</a>
          <button className="theme-toggle" onClick={onToggleTheme} title="切换主题">
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <Button type="primary" icon={<ArrowRightOutlined />} onClick={onEnter} className="neon-glow">
            进入工作台
          </Button>
        </div>
      </nav>

      {/* Hero 区 */}
      <section className="landing-hero">
        <div className="hero-deco" />
        <div className="hero-badge">
          <span className="pulse-dot" style={{ width: 6, height: 6 }} />
          NL → SQL → CHART · POWERED BY LLM
        </div>
        <h1>
          用中文提问，<br />
          <span className="text-gradient">让数据库自己回答</span>
        </h1>
        <p className="hero-sub">
          上传 SQLite 数据库文件，用自然语言提问。大模型自动生成 SQL、执行查询、
          从文本字段提取隐含信息，并生成可视化图表与详细分析报告。
          无需懂 SQL，即可深度探索你的数据。
        </p>
        <div className="hero-cta">
          <Button
            type="primary"
            size="large"
            icon={<ThunderboltOutlined />}
            onClick={onEnter}
            className="neon-glow"
            style={{ height: 46, paddingInline: 28, fontWeight: 600, fontSize: 15 }}
          >
            立即开始探索
          </Button>
          <Button
            size="large"
            icon={<GithubOutlined />}
            onClick={() => scrollTo('features')}
            style={{ height: 46, paddingInline: 24, fontSize: 14 }}
          >
            查看核心特性
          </Button>
        </div>
      </section>

      {/* 特性区 */}
      <section className="landing-section" id="features">
        <div className="section-head">
          <div className="section-eyebrow">CORE FEATURES</div>
          <h2 className="section-title">为什么选择它</h2>
          <p className="section-desc">
            不止是 Text-to-SQL，更是一个能理解文本字段隐含信息、自动可视化的智能数据分析平台。
          </p>
        </div>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <div
              key={i}
              className="feature-card fade-in"
              style={{ '--accent': f.accent, animationDelay: `${i * 60}ms` }}
            >
              <div className="fc-icon">{f.icon}</div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 流程区 */}
      <section className="landing-section" id="workflow">
        <div className="section-head">
          <div className="section-eyebrow">HOW IT WORKS</div>
          <h2 className="section-title">四步完成数据探索</h2>
          <p className="section-desc">
            从上传到获得图表分析报告，整个流程不到一分钟。
          </p>
        </div>
        <div className="steps-grid">
          {STEPS.map((s, i) => (
            <div key={i} className="step-card fade-in" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="step-num">STEP</div>
              <h4>{s.title}</h4>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 技术栈区 */}
      <section className="landing-section" id="tech">
        <div className="section-head">
          <div className="section-eyebrow">TECH STACK</div>
          <h2 className="section-title">现代技术栈构建</h2>
          <p className="section-desc">
            后端 Python + FastAPI，前端 React + Ant Design，大模型兼容 OpenAI / DeepSeek / Ollama。
          </p>
        </div>
        <div className="feature-grid">
          <div className="feature-card" style={{ '--accent': 'var(--neon-cyan)' }}>
            <div className="fc-icon" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 15 }}>PY</div>
            <h3>FastAPI 后端</h3>
            <p>Python + FastAPI + SQLite3 只读连接 + OpenAI SDK。uv 管理依赖，单进程同时服务 API 与前端产物。</p>
          </div>
          <div className="feature-card" style={{ '--accent': 'var(--neon-purple)' }}>
            <div className="fc-icon" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 15 }}>JS</div>
            <h3>React + AntD 前端</h3>
            <p>React 18 + Vite + Ant Design 5 + ECharts。深色霓虹主题，JetBrains Mono 字体，响应式布局。</p>
          </div>
          <div className="feature-card" style={{ '--accent': 'var(--neon-lime)' }}>
            <div className="fc-icon" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 15 }}>AI</div>
            <h3>多模型兼容</h3>
            <p>通过 OpenAI 兼容接口，一套代码支持 OpenAI / DeepSeek / 本地 Ollama。图表推断有兜底，无 key 也能用。</p>
          </div>
        </div>
      </section>

      {/* CTA 区 */}
      <section className="landing-section">
        <div className="landing-cta">
          <h2>准备好探索你的数据了吗？</h2>
          <p>
            上传你的 SQLite 数据库，用一句中文开始提问。<br />
            大模型会理解你的意图，生成 SQL，提取信息，绘制图表，给出分析。
          </p>
          <Button
            type="primary"
            size="large"
            icon={<ArrowRightOutlined />}
            onClick={onEnter}
            className="neon-glow"
            style={{ height: 48, paddingInline: 32, fontWeight: 600, fontSize: 15 }}
          >
            进入工作台
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <span>© 2026 SQLite 智能查询助手 · Built with FastAPI + React + LLM</span>
        <span>NL → SQL → CHART · READ-ONLY · SAFE</span>
      </footer>
    </div>
  )
}
