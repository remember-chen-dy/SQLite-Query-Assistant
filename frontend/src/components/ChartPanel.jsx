import { useEffect, useRef } from 'react'
import ReactECharts from 'echarts-for-react'
import { Empty, Typography } from 'antd'

const { Text } = Typography

const PALETTE = ['#00f0ff', '#b388ff', '#00ff9d', '#ffb800', '#ff4757', '#ff6ad5', '#7ee8fa', '#80ff72']

/**
 * 根据 analysis.chart 与查询结果自动生成图表
 * - 支持 bar / line / pie
 * - 同 x 的 y 自动求和聚合
 * - 自动跟随亮色/暗色主题
 */
export default function ChartPanel({ chart, columns, rows }) {
  const ref = useRef(null)

  useEffect(() => {
    const handler = () => ref.current?.getEchartsInstance().resize()
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  if (!chart || chart.type === 'none' || !chart.type || !chart.x_field || !chart.y_field) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={<Text style={{ color: 'var(--text-faint)' }}>该查询不适合生成图表</Text>}
        style={{ padding: 30 }}
      />
    )
  }

  // 聚合
  const map = new Map()
  rows.forEach((r) => {
    const x = r[chart.x_field]
    const y = Number(r[chart.y_field])
    if (x === null || x === undefined || isNaN(y)) return
    map.set(x, (map.get(x) || 0) + y)
  })
  const xs = [...map.keys()]
  const ys = [...map.values()]

  if (!xs.length) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={<Text style={{ color: 'var(--text-faint)' }}>无可绘制数据</Text>}
        style={{ padding: 30 }}
      />
    )
  }

  // 读取当前主题
  const isDark = !document.body.classList.contains('theme-light')

  const type = chart.type
  const axisLineColor = isDark ? '#2a3444' : '#e1e6ee'
  const axisLabelColor = isDark ? '#8b97a6' : '#5a6573'
  const splitLineColor = isDark ? '#1f2836' : '#eef1f6'
  const titleColor = isDark ? '#e6edf3' : '#1a2230'
  const tooltipBg = isDark ? '#1a2230' : '#ffffff'
  const tooltipBorder = isDark ? '#2a3444' : '#e1e6ee'
  const tooltipText = isDark ? '#e6edf3' : '#1a2230'
  const pieBorderColor = isDark ? '#0a0e14' : '#ffffff'
  const lineColor = isDark ? '#00f0ff' : '#0891b2'
  const areaColorTop = isDark ? 'rgba(0,240,255,0.25)' : 'rgba(8,145,178,0.2)'
  const areaColorBottom = isDark ? 'rgba(0,240,255,0)' : 'rgba(8,145,178,0)'

  const option = {
    backgroundColor: 'transparent',
    title: {
      text: chart.title || '查询结果可视化',
      left: 'center',
      top: 4,
      textStyle: {
        color: titleColor,
        fontSize: 14,
        fontFamily: "'Space Grotesk', sans-serif",
        fontWeight: 600,
      },
    },
    tooltip: {
      trigger: type === 'pie' ? 'item' : 'axis',
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      textStyle: { color: tooltipText, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 },
    },
    grid: { left: 56, right: 28, top: 50, bottom: 60 },
    legend:
      type === 'pie'
        ? { bottom: 0, textStyle: { color: axisLabelColor, fontSize: 11 }, type: 'scroll' }
        : undefined,
    xAxis:
      type === 'pie'
        ? undefined
        : {
            type: 'category',
            data: xs.map(String),
            axisLine: { lineStyle: { color: axisLineColor } },
            axisLabel: {
              color: axisLabelColor,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              rotate: xs.length > 8 ? 30 : 0,
            },
            axisTick: { lineStyle: { color: axisLineColor } },
          },
    yAxis:
      type === 'pie'
        ? undefined
        : {
            type: 'value',
            axisLine: { show: false },
            axisLabel: { color: axisLabelColor, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 },
            splitLine: { lineStyle: { color: splitLineColor } },
          },
    series:
      type === 'pie'
        ? [
            {
              name: chart.y_field,
              type: 'pie',
              radius: ['38%', '62%'],
              center: ['50%', '46%'],
              data: xs.map((x, i) => ({
                name: String(x),
                value: ys[i],
                itemStyle: { color: PALETTE[i % PALETTE.length] },
              })),
              label: { color: axisLabelColor, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 },
              itemStyle: { borderColor: pieBorderColor, borderWidth: 2 },
            },
          ]
        : [
            {
              name: chart.y_field,
              type: type === 'line' ? 'line' : 'bar',
              data: ys,
              smooth: type === 'line',
              symbol: 'circle',
              symbolSize: 7,
              lineStyle: { width: 2.5, color: lineColor, shadowColor: isDark ? 'rgba(0,240,255,0.6)' : 'rgba(8,145,178,0.4)', shadowBlur: 10 },
              itemStyle: {
                color: type === 'line' ? lineColor : null,
                borderRadius: type === 'bar' ? [4, 4, 0, 0] : null,
              },
              areaStyle:
                type === 'line'
                  ? {
                      color: {
                        type: 'linear',
                        x: 0, y: 0, x2: 0, y2: 1,
                        colorStops: [
                          { offset: 0, color: areaColorTop },
                          { offset: 1, color: areaColorBottom },
                        ],
                      },
                    }
                  : undefined,
              barMaxWidth: 36,
            },
          ],
    color: PALETTE,
    animationDuration: 800,
    animationEasing: 'cubicOut',
  }

  return (
    <div className="chart-wrap">
      <ReactECharts
        ref={ref}
        option={option}
        style={{ height: 360, width: '100%' }}
        notMerge
      />
    </div>
  )
}
