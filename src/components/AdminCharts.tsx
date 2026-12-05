import { useId } from 'react'

export function Sparkline({ values, color = '#1c6b45' }: { values: number[]; color?: string }) {
  const width = 88
  const height = 32
  const max = Math.max(1, ...values)
  const step = values.length > 1 ? width / (values.length - 1) : width
  const coords = values.map((value, index) => {
    const x = index * step
    const y = height - 3 - (value / max) * (height - 8)
    return [x, y] as const
  })
  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `0,${height} ${line} ${width},${height}`
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
      <polygon points={area} fill={color} opacity="0.14" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export function TrendChart({ points, formatValue, formatTip = formatValue }: { points: { label: string; value: number }[]; formatValue: (value: number) => string; formatTip?: (value: number) => string }) {
  const rawId = useId().replace(/:/g, '')
  const width = 640
  const height = 228
  const pad = { left: 44, right: 16, top: 22, bottom: 28 }
  const max = Math.max(1, ...points.map((point) => point.value))
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom
  const coords = points.map((point, index) => {
    const x = pad.left + (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW)
    const y = pad.top + plotH - (point.value / max) * plotH
    return { ...point, x, y }
  })
  const line = coords.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')
  const area = `${line} L${coords.at(-1)?.x.toFixed(1) ?? pad.left} ${(pad.top + plotH).toFixed(1)} L${coords[0]?.x.toFixed(1) ?? pad.left} ${(pad.top + plotH).toFixed(1)} Z`
  const peak = coords.reduce((best, point) => point.value > best.value ? point : best, coords[0])
  const ticks = [0, 0.5, 1]
  const labelAt = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])

  return (
    <svg className="trend" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`최근 14일 결제 추이, 가장 높은 날 ${peak ? formatTip(peak.value) : '0'}`}>
      <defs>
        <linearGradient id={rawId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c6b45" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#1c6b45" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((tick) => {
        const y = pad.top + plotH - tick * plotH
        return (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e6ece8" strokeWidth="1" />
            <text x={pad.left - 8} y={y + 3} textAnchor="end" className="trend-axis">{formatValue(max * tick)}</text>
          </g>
        )
      })}
      <path d={area} fill={`url(#${rawId})`} />
      <path d={line} fill="none" stroke="#1c6b45" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {coords.map((point) => (
        <circle key={point.label + point.x} cx={point.x} cy={point.y} r={point.value > 0 ? 2.4 : 0} fill="#1c6b45" />
      ))}
      {peak && peak.value > 0 && (() => {
        const tip = formatTip(peak.value)
        const tipWidth = Math.max(64, tip.length * 7.6 + 18)
        const tipX = Math.max(pad.left, Math.min(peak.x - tipWidth / 2, width - pad.right - tipWidth))
        const tipY = Math.max(2, peak.y - 26)
        return (
          <g>
            <rect x={tipX} y={tipY} width={tipWidth} height="18" rx="9" fill="#14241c" />
            <text x={tipX + tipWidth / 2} y={tipY + 12} textAnchor="middle" className="trend-tip">{tip}</text>
          </g>
        )
      })()}
      {coords.map((point, index) => labelAt.has(index) ? (
        <text key={point.label} x={point.x} y={height - 8} textAnchor="middle" className="trend-axis">{point.label}</text>
      ) : null)}
    </svg>
  )
}

export function Donut({ parts, caption }: { parts: { label: string; value: number; color: string }[]; caption: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const radius = 46
  const circumference = 2 * Math.PI * radius
  let cursor = 0
  return (
    <div className="donut-wrap">
      <svg className="donut" viewBox="0 0 120 120" role="img" aria-label={`${caption} ${total}`}>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e7eee9" strokeWidth="10" />
        {total > 0 && parts.map((part) => {
          const length = (part.value / total) * circumference
          const dash = `${length} ${circumference - length}`
          const offset = -cursor
          cursor += length
          return (
            <circle
              key={part.label}
              cx="60"
              cy="60"
              r={radius}
              fill="none"
              stroke={part.color}
              strokeWidth="10"
              strokeDasharray={dash}
              strokeDashoffset={offset}
              strokeLinecap="butt"
              transform="rotate(-90 60 60)"
            />
          )
        })}
        <text x="60" y="56" textAnchor="middle" className="donut-total">{total}</text>
        <text x="60" y="72" textAnchor="middle" className="donut-caption">{caption}</text>
      </svg>
      <ul className="admin-legend">
        {parts.map((part) => (
          <li key={part.label}>
            <span><i style={{ background: part.color }} />{part.label}</span>
            <b>{part.value}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
