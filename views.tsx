import { Shape } from './shapes'
import { memo, useState } from 'react'
import {
  ShoppingBag,
  ScanSearch,
  Target,
  Images,
  Megaphone,
  Star,
  Package,
  ChartNoAxesCombined,
  StickyNote,
  Square,
  SquareCheck,
} from 'lucide-react'
import { topic, themes, Doc } from './data'
import { layout, bounds, path, Box, nodeFontFamily, nodeWeight, captionSize, captionStep } from './layout'
export const symbols = [
  ShoppingBag,
  ScanSearch,
  Target,
  Images,
  Megaphone,
  Star,
  Package,
  ChartNoAxesCombined,
]
const sample = topic(
  '主主题',
  [1, 2, 3, 4].map((i) => topic('分支', [topic('示例'), topic('示例')])),
)
const miniGraphs = Array.from({ length: 39 }, (_, i) => layout(sample, i, 58, 27))
export function extent(g: ReturnType<typeof layout>, k: number) {
  const b = bounds(g.nodes)
  let x = 0,
    y = 0
  if (k >= 28 && k <= 29 && g.nodes.length > 1) {
    const l = g.nodes.filter((n) => n.d === 1)[0],
      r = Math.hypot(l.x, l.y)
    const step = Math.max(...g.nodes.map((n) => Math.hypot(n.w, n.h)))
    const m = Math.max(...g.nodes.map((n) => Math.hypot(n.x, n.y))) + (step + 100) / 2
    return { l: -m, t: -m, w: m * 2, h: m * 2 }
  }
  if ((k >= 8 && k <= 17) || k >= 31) {
    x = k === 8 ? Math.max(...g.nodes.map((n) => n.w)) + 90 : 100
    y = 70
  }
  if (k === 26 || k === 27) {
    x = 85
    y = 60
  }
  return { l: b.l - x, t: b.t - y, w: b.w + 2 * x, h: b.h + 2 * y }
}
export const Mini = memo(function Mini({
  k,
  theme = -1,
  rain = false,
}: {
  k: number
  theme?: number
  rain?: boolean
}) {
  const g = miniGraphs[k],
    z = extent(g, k),
    c = themes[Math.max(theme, 0)],
    color = (b: number) => (rain && b >= 0 ? themes[[0, 3, 1, 2][b % 4]][1] : c[1])
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox={[z.l - 8, z.t - 8, z.w + 16, z.h + 16].join(' ')}
    >
      {g.marks.map((m, i) => (
        <path
          key={i}
          d={m.p}
          stroke={theme === -1 ? '#637795' : c[5]}
          strokeWidth="7"
          fill={m.fill ? c[2] : 'none'}
        />
      ))}
      {g.edges.map(({ a, b, kind }) => (
        <path
          key={b.topic.id}
          d={path(a, b, kind, '曲线')}
          stroke={theme === -1 ? '#637795' : color(b.b)}
          strokeWidth="6"
          fill="none"
        />
      ))}
      {g.nodes.map((n) => (
        <rect
          key={n.topic.id}
          x={n.x - n.w / 2}
          y={n.y - n.h / 2}
          width={n.w}
          height={n.h}
          rx={k === 30 ? 100 : 10}
          fill={
            !n.d || (theme !== -1 && n.d === 1)
              ? color(n.b)
              : n.d === 1
                ? '#D9E8FD'
                : theme === -1
                  ? 'white'
                  : c[2]
          }
          stroke={!n.d ? c[1] : theme === -1 ? '#617599' : color(n.b)}
          strokeWidth="5"
        />
      ))}
    </svg>
  )
})
export function colorFor(doc: Doc, n: Box) {
  return themes[doc.rainbow && n.b >= 0 ? [0, 3, 1, 2, 4, 5][n.b % 6] : doc.theme]
}
export function RenderNode({
  n,
  doc,
  active,
  onTask,
  onPreview,
  onResize,
  scale,
  onLink,
  onNote,
  onFold,
}: {
  n: Box
  doc: Doc
  active: boolean
  onPreview: () => void
  onResize: (width: number) => void
  scale: number
  onLink: () => void
  onTask: () => void
  onNote: () => void
  onFold: () => void
}) {
  const [preview, resize] = useState(0)
  const t = n.topic,
    c = colorFor(doc, n),
    Icon = t.icon == null ? null : symbols[t.icon]
  const ink =
    t.ink ||
    (!n.d && t.shape !== 5 && t.shape !== 18 && (t.alpha ?? 100) > 40
      ? '#fff'
      : n.d === 1
        ? c[3]
        : themes[doc.theme][4])
  const bg = t.fill || (!n.d ? c[1] : n.d === 1 ? c[2] : themes[doc.theme][6])
  const w = n.tw || n.w,
    h = n.th || n.h,
    ph = n.ph || 0
  const pw = t.pw || 150,
    py = t.below ? h / 2 - ph : -h / 2 + 10
  const innerPad = [22, 17, 10][Math.min(2, n.d)]
  const left = -w / 2 + innerPad
  const iconX = left + (t.task != null ? 21 : 0)
  const textLeft = iconX + (Icon ? 25 : 0)
  const textRight = w / 2 - innerPad - (t.note ? 21 : 0)
  const titleHalf = (n.titleWidth ?? textRight - textLeft) / 2
  const textX =
    t.align === 0
      ? textLeft
      : t.align === 2
        ? textRight
        : Math.min(textRight - titleHalf, Math.max(0, textLeft + titleHalf))
  const family = nodeFontFamily(t.font)
  const anchor = t.align === 0 ? 'start' : t.align === 2 ? 'end' : 'middle'
  const r = n.d === 0 ? 13 : n.d === 1 ? 9 : 5
  const cap = n.caption || [],
    cy = (t.below ? -ph : ph) / 2 - (cap.length ? cap.length * captionStep + 5 : 0) / 2
  const shape = t.shape ?? (doc.k === 30 ? 2 : [0, 3, 1][doc.shape])
  const check = t.task ? SquareCheck : Square,
    Check = check
  return (
    <g
      data-node={t.id}
      transform={'translate(' + n.x + ' ' + n.y + ')'}
      style={{ color: ink, cursor: 'pointer' }}
    >
      {t.frame && (
        <rect
          x={-n.w / 2 - 6}
          y={-n.h / 2 - 6}
          width={n.w + 12}
          height={n.h + 12}
          fill="none"
          rx={r}
          stroke={c[1]}
          strokeDasharray="5 3"
        />
      )}
      <rect
        className="halo"
        x={-n.w / 2 - 3}
        y={-n.h / 2 - 3}
        width={n.w + 6}
        height={n.h + 6}
        fill="none"
        rx={r + 2}
        stroke={c[1]}
        opacity={active ? 1 : 0}
        strokeWidth="1.7"
      />
      {!n.d && t.shape == null && (doc.k === 16 || doc.k === 17) ? (
        <path
          transform={doc.k === 17 ? 'scale(-1,1)' : ''}
          d={
            'M' +
            n.w / 2 +
            ',' +
            -n.h * 0.62 +
            'Q' +
            n.w / 2 +
            ',' +
            -n.h * 0.8 +
            ' ' +
            (n.w / 2 - 16) +
            ',' +
            -n.h * 0.8 +
            'Q' +
            -n.w * 0.47 +
            ',' +
            -n.h * 0.62 +
            ' ' +
            -n.w * 0.6 +
            ',0 Q' +
            -n.w * 0.47 +
            ',' +
            n.h * 0.62 +
            ' ' +
            (n.w / 2 - 16) +
            ',' +
            n.h * 0.8 +
            'Q' +
            n.w / 2 +
            ',' +
            n.h * 0.8 +
            ' ' +
            n.w / 2 +
            ',' +
            n.h * 0.62 +
            'Z'
          }
          fill={bg}
        />
      ) : (
        <Shape
          i={shape}
          w={n.w}
          h={n.h}
          r={r}
          color={bg}
          alpha={t.alpha}
          stroke={t.border || (t.borderW ? c[1] : doc.k === 30 || n.d === 1 ? c[5] + '75' : 'none')}
          weight={t.borderW ?? 1}
          dash={t.dashed}
        />
      )}
      {t.pic && (
        <>
          <image
            href={t.pic}
            width={pw}
            height={ph - 10}
            x={-pw / 2}
            y={py}
            preserveAspectRatio="xMidYMid meet"
            style={{ cursor: 'zoom-in' }}
            onDoubleClick={(e) => {
              e.stopPropagation()
              onPreview()
            }}
          >
            <title>双击查看大图，选中后拖动右下角缩放</title>
          </image>
          {active && (
            <g className="guide">
              <rect
                x={-pw / 2}
                y={py}
                width={preview || pw}
                height={(preview || pw) / (t.ratio || 1)}
                rx="2"
                stroke="#2878f8"
                strokeWidth={1.2 / scale}
                fill="none"
                pointerEvents="none"
              />
              <circle
                data-resize=""
                style={{ cursor: 'nwse-resize' }}
                cx={-pw / 2 + (preview || pw)}
                cy={py + (preview || pw) / (t.ratio || 1)}
                r={6 / scale}
                fill="white"
                stroke="#2878f8"
                strokeWidth={2 / scale}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  const el = e.currentTarget
                  el.setPointerCapture(e.pointerId)
                  const width = (v: PointerEvent) =>
                    Math.max(32, Math.min(1200, Math.round(pw + (v.clientX - e.clientX) / scale)))
                  el.onpointermove = (v) => resize(width(v))
                  el.onpointerup = (v) => {
                    if (width(v) !== pw) onResize(width(v))
                    resize(0)
                  }
                  el.onlostpointercapture = () => {
                    resize(0)
                    el.onpointermove = null
                    el.onpointerup = null
                  }
                }}
              />
            </g>
          )}
        </>
      )}
      {cap.map((s, i) => (
        <text
          key={'c' + i}
          onClick={
            s.startsWith('↗')
              ? (e) => {
                  e.stopPropagation()
                  onLink()
                }
              : undefined
          }
          textDecoration={s.startsWith('↗') ? 'underline' : undefined}
          x={t.align === 0 ? left : t.align === 2 ? -left : 0}
          y={cy + (n.rich ? n.rich.height / 2 : n.lines.length * n.font * 0.725) + captionStep * (i + 1)}
          style={{ fontFamily: family, fontVariantNumeric: 'tabular-nums', whiteSpace: 'pre' }}
          fontSize={captionSize}
          fontWeight={400}
          textAnchor={anchor}
          fill={ink}
          opacity={0.92}
        >
          {s}
        </text>
      ))}
      <g transform={'translate(0 ' + cy + ')'}>
        {Icon && <Icon x={iconX} y={n.d ? -9 : -10.5} size={n.d ? 18 : 21} strokeWidth={1.9} />}
        {t.task != null && (
          <Check
            x={left}
            y={-8}
            size={16}
            onClick={(e) => {
              e.stopPropagation()
              onTask()
            }}
          />
        )}
        {t.note && (
          <g
            onClick={(e) => {
              e.stopPropagation()
              onNote()
            }}
          >
            <title>{t.note}</title>
            <StickyNote x={w / 2 - 24} y={-8} size={16} />
          </g>
        )}
        <text
          fill={ink}
          fontSize={n.font}
          fontWeight={nodeWeight(t, n.d)}
          textAnchor={anchor}
          style={{ fontStyle: t.italic ? 'italic' : undefined, fontFamily: family, whiteSpace: 'pre' }}
          textDecoration={
            n.rich ? undefined : t.task || t.strike ? 'line-through' : t.underline ? 'underline' : undefined
          }
        >
          {n.rich
            ? n.rich.lines.map((line, i) => (
                <tspan key={i} x={textX} y={line.y}>
                  {line.parts.map(({ text, run }, j) => {
                    const underlined = run?.underline ?? t.underline
                    return (
                      <tspan
                        key={j}
                        fill={run?.ink}
                        fontSize={run?.size}
                        fontWeight={run?.bold == null ? undefined : run.bold ? 700 : 400}
                        fontStyle={run?.italic == null ? undefined : run.italic ? 'italic' : 'normal'}
                        textDecoration={
                          t.task || t.strike
                            ? underlined
                              ? 'line-through underline'
                              : 'line-through'
                            : underlined
                              ? 'underline'
                              : undefined
                        }
                      >
                        {text}
                      </tspan>
                    )
                  })}
                </tspan>
              ))
            : n.lines.map((s, i) => (
                <tspan key={i} x={textX} y={(i - (n.lines.length - 1) / 2) * n.font * 1.45 + n.font * 0.35}>
                  {s}
                </tspan>
              ))}
        </text>
      </g>
      {!!t.c.length && (
        <g
          className="fold"
          opacity={t.fold ? 1 : 0}
          style={{ pointerEvents: t.fold ? 'auto' : undefined }}
          transform={'translate(' + (n.x < 0 ? -n.w / 2 : n.w / 2) + ' 0)'}
          onClick={(e) => {
            e.stopPropagation()
            onFold()
          }}
        >
          <circle r="9" fill="white" stroke={c[5]} />
          <text y="4" fontSize="13" textAnchor="middle" fill={c[1]}>
            {t.fold ? '+' : '−'}
          </text>
        </g>
      )}
    </g>
  )
}
export function Boundaries({
  nodes,
  byID,
  color,
  open,
}: {
  nodes: Box[]
  byID: Map<string, Box>
  color: string
  open: (id: string, index: number) => void
}) {
  return (
    <>
      {nodes.flatMap(({ topic: p }) => {
        if (!p.boundaries?.length) return []
        // During a drag the preview topic may be a copy with a temporary offset.
        const children = new Set(p.c.map((child) => child.id))
        return p.boundaries.map(({ ids, title }, i) => {
          const group: Box[] = []
          function collect(n: Box) {
            group.push(n)
            for (const c of n.topic.c) {
              const b = byID.get(c.id)
              if (b && !c.float) collect(b)
            }
          }
          for (const id of ids) {
            const n = byID.get(id)
            if (n && children.has(id)) collect(n)
          }
          if (!group.length) return null
          const z = bounds(group),
            w = Math.max(z.w + 18, Math.min(16, title.length) * 13 + 14)
          return (
            <g
              key={p.id + '#' + i}
              data-boundary={i}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => open(p.id, i)}
              style={{ cursor: 'pointer' }}
            >
              <title>编辑分组外框</title>
              <rect
                x={z.l - 9}
                y={z.t - 9}
                width={w}
                height={z.h + 18}
                stroke={color}
                strokeDasharray="6 4"
                fill={color}
                fillOpacity=".04"
                rx="10"
                pointerEvents="stroke"
              />
              <rect
                x={z.l - 9}
                y={z.t - 9}
                width={w}
                height={z.h + 18}
                rx="10"
                stroke="transparent"
                strokeWidth={8}
                fill="none"
                className="guide"
              />
              {title && (
                <g transform={'translate(' + (z.l - 7) + ' ' + (z.t - 19) + ')'}>
                  <rect width={Math.min(16, title.length) * 13 + 14} height={19} rx={5} fill={color} />
                  <text x="7" y="14" fontSize="12" fill="white">
                    {title.length > 16 ? title.slice(0, 15) + '…' : title}
                  </text>
                </g>
              )}
            </g>
          )
        })
      })}
    </>
  )
}
