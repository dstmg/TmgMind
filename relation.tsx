import { Box } from './layout'
import { Relation } from './data'
import { useState } from 'react'
type Point = { x: number; y: number }
export function Connector({
  a,
  b,
  r,
  active,
  onSelect,
  modify,
  scale,
  index,
}: {
  a: Box
  b: Box
  r: Relation
  active: boolean
  onSelect: () => void
  modify: (r: Relation) => void
  scale: number
  index: number
}) {
  const [delta, move] = useState<Point | null>(null)
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2
  const off = {
    x: r.offsetX ?? (Math.abs(a.x - b.x) < 120 ? 110 : 0),
    y: r.offset ?? (Math.abs(a.x - b.x) < 120 ? 0 : -110),
  }
  const cx = x + off.x + (delta?.x || 0),
    cy = y + off.y + (delta?.y || 0)
  const end = (n: Box) => {
    const dx = cx - n.x,
      dy = cy - n.y,
      t = Math.min(0.95, 1 / Math.max(Math.abs(dx) / (n.w / 2 + 4), Math.abs(dy) / (n.h / 2 + 4)))
    return { x: n.x + t * dx, y: n.y + t * dy }
  }
  const p = end(a),
    q = end(b),
    mx = (p.x + 2 * cx + q.x) / 4,
    my = (p.y + 2 * cy + q.y) / 4
  const color = r.color || '#ee8d34',
    id = 'arrow' + index
  const path = 'M' + p.x + ',' + p.y + ' Q' + cx + ',' + cy + ' ' + q.x + ',' + q.y
  return (
    <g
      data-rel={index}
      style={{ cursor: 'pointer' }}
      onPointerDown={(e) => {
        e.stopPropagation()
        onSelect()
      }}
    >
      <defs>
        <marker id={id} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0 1 L7 4 L0 7Z" fill={color} />
        </marker>
      </defs>
      {active && (
        <path
          d={path}
          className="guide"
          fill="none"
          stroke="#2878f8"
          strokeWidth={(r.width || 2) + 5 / scale}
          opacity=".14"
        />
      )}
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={r.width || 2}
        strokeDasharray={r.dash === false ? '' : '7 4'}
        markerEnd={r.arrow === false ? '' : 'url(#' + id + ')'}
      />
      <path d={path} fill="none" className="guide hit" stroke="transparent" strokeWidth={15 / scale} />
      {r.title && (
        <text
          x={mx}
          y={my - 10}
          fill={color}
          stroke="white"
          strokeWidth="4"
          paintOrder="stroke"
          fontSize="14"
          textAnchor="middle"
        >
          {r.title}
        </text>
      )}
      {active && (
        <g className="guide">
          <path d={'M' + mx + ',' + my + ' L' + cx + ',' + cy} stroke={color} strokeDasharray="3 3" />
          <circle
            cx={cx}
            cy={cy}
            r={7 / scale}
            stroke={color}
            strokeWidth={2 / scale}
            fill="white"
            style={{ cursor: 'move' }}
            onPointerDown={(e) => {
              e.stopPropagation()
              const el = e.currentTarget
              el.setPointerCapture(e.pointerId)
              const diff = (ev: PointerEvent) => ({
                x: (ev.clientX - e.clientX) / scale,
                y: (ev.clientY - e.clientY) / scale,
              })
              el.onpointermove = (ev) => move(diff(ev))
              el.onpointerup = (ev) => {
                const d = diff(ev)
                modify({ offsetX: off.x + d.x, offset: off.y + d.y })
              }
              el.onlostpointercapture = () => {
                move(null)
                el.onpointermove = null
                el.onpointerup = null
              }
            }}
          />
        </g>
      )}
    </g>
  )
}
