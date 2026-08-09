import React, { useState, useEffect, useCallback } from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider, theme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import App from './App.jsx'
import './styles/global.css'

const THEME_KEY = 'app-theme'

function getInitialTheme() {
  const saved = localStorage.getItem(THEME_KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return 'dark' // 默认深色
}

function Root() {
  const [appTheme, setAppTheme] = useState(getInitialTheme)

  // 同步 body class + 持久化
  useEffect(() => {
    document.body.classList.toggle('theme-light', appTheme === 'light')
    document.body.classList.toggle('theme-dark', appTheme === 'dark')
    localStorage.setItem(THEME_KEY, appTheme)
  }, [appTheme])

  const toggleTheme = useCallback(() => {
    setAppTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  }, [])

  const isDark = appTheme === 'dark'

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: isDark
          ? {
              colorPrimary: '#00f0ff',
              colorBgBase: '#0a0e14',
              colorBgContainer: '#121821',
              colorBgElevated: '#1a2230',
              colorBorder: '#2a3444',
              colorBorderSecondary: '#1f2836',
              colorText: '#e6edf3',
              colorTextSecondary: '#8b97a6',
              colorTextTertiary: '#6b7785',
              fontFamily: "'Jost', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontFamilyCode: "'JetBrains Mono', ui-monospace, monospace",
              borderRadius: 8,
              colorInfo: '#00f0ff',
              colorSuccess: '#00ff9d',
              colorWarning: '#ffb800',
              colorError: '#ff4757',
            }
          : {
              colorPrimary: '#0891b2',
              colorBgBase: '#f5f7fa',
              colorBgContainer: '#ffffff',
              colorBgElevated: '#ffffff',
              colorBorder: '#e1e6ee',
              colorBorderSecondary: '#eef1f6',
              colorText: '#1a2230',
              colorTextSecondary: '#5a6573',
              colorTextTertiary: '#8b95a3',
              fontFamily: "'Jost', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontFamilyCode: "'JetBrains Mono', ui-monospace, monospace",
              borderRadius: 8,
              colorInfo: '#0891b2',
              colorSuccess: '#059669',
              colorWarning: '#d97706',
              colorError: '#dc2626',
            },
        components: isDark
          ? {
              Layout: {
                headerBg: '#0d1218', bodyBg: '#0a0e14', siderBg: '#0d1218',
                headerHeight: 64, headerPadding: '0 24px',
              },
              Card: { colorBgContainer: '#121821', colorBorderSecondary: '#2a3444', paddingLG: 20 },
              Table: {
                headerBg: '#1a2230', headerColor: '#e6edf3', rowHoverBg: '#1a2230',
                borderColor: '#1f2836', headerSplitColor: '#2a3444', cellPaddingBlock: 10, cellPaddingInline: 14,
              },
              Button: { primaryShadow: 'none', defaultBorderColor: '#2a3444', fontWeight: 500 },
              Menu: {
                itemBg: 'transparent', itemColor: '#8b97a6',
                itemSelectedBg: 'rgba(0,240,255,0.1)', itemSelectedColor: '#00f0ff',
                itemHoverBg: 'rgba(0,240,255,0.06)',
              },
              Input: { colorBgContainer: '#0d1218', activeBorderColor: '#00f0ff', hoverBorderColor: '#3a4860' },
              TextArea: { colorBgContainer: '#0d1218' },
              Tag: { defaultBg: '#1a2230', defaultColor: '#e6edf3' },
              Tooltip: { colorBgSpotlight: '#1a2230' },
              Modal: { contentBg: '#121821', headerBg: '#121821' },
            }
          : {
              Layout: {
                headerBg: '#ffffff', bodyBg: '#f5f7fa', siderBg: '#ffffff',
                headerHeight: 64, headerPadding: '0 24px',
              },
              Card: { colorBgContainer: '#ffffff', colorBorderSecondary: '#e1e6ee', paddingLG: 20 },
              Table: {
                headerBg: '#f8fafc', headerColor: '#1a2230', rowHoverBg: '#f8fafc',
                borderColor: '#eef1f6', cellPaddingBlock: 10, cellPaddingInline: 14,
              },
              Button: { fontWeight: 500 },
              Input: { colorBgContainer: '#ffffff', activeBorderColor: '#0891b2' },
            },
      }}
    >
      <App appTheme={appTheme} toggleTheme={toggleTheme} />
    </ConfigProvider>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
)
