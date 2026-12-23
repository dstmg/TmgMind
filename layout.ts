import type { Run } from './rich'

export const categories = [
  ['逻辑图', '向右逻辑图', '左右逻辑图', '括号图', '向左逻辑图'],
  ['架构图', '组织架构图', '向下分布图', '向上分布图', '上下分布图'],
  [
    '时间线',
    'S型时间线-水平',
    '时间线-向右',
    '时间线-向下',
    '时间线-向左',
    '时间线-向上',
    '时间线-水平离轴',
    '时间线-离轴向左',
    '时间线-离轴向右',
  ],
  ['鱼骨图', '鱼骨图-向右', '鱼骨图-向左'],
  ['单向树形图 · 垂直', ...['右下', '左下', '右上', '左上'].map((s) => '树形图-' + s)],
  ['单向树形图 · 水平', ...['左上', '左下', '右上', '右下'].map((s) => '树形图-水平' + s)],
  ['特殊结构', '矩阵图', '树形表格', '扇形图', '圆圈图', '气泡图'],
  ...['交叉', '对称'].map((s) => [
    '双向' + s + '树形图',
    ...['下', '上', '左', '右'].map((d) => '树形' + s + '-向' + d),
  ]),
]
export const layouts = categories.flatMap((c) => c.slice(1))
export const common = [0, 1, 4, 5, 16, 2, 27, 28, 29, 30, 9, 31]
export type Sample = {
  date: string
  impressions?: number
  clicks?: number
  visitors?: number
  orders?: number
  paid?: number
  spend?: number
  revenue?: number
  price?: number
  sales?: number
}
export type Topic = {
  jump?: string
  metrics?: Partial<Omit<Sample, 'spend' | 'revenue' | 'price' | 'sales'>> & {
    formula?: string
    label?: string
    percent?: boolean
    history?: Sample[]
  }
  product?: {
    platform?: string
    sku?: string
    shop?: string
    price?: number
    sales?: number
    cost?: number
    imageUrl?: string
    point?: string
    pack?: number
    shipping?: number
    promo?: number
    fee?: number
  }
  ad?: { spend?: number; revenue?: number; target?: number }
  due?: string
  priority?: number
  owner?: string
  progress?: number
  id: string
  t: string
  runs?: Run[]
  c: Topic[]
  note?: string
  fill?: string
  ink?: string
  bold?: boolean
  size?: number
  fold?: boolean
  frame?: boolean
  task?: boolean
  icon?: number
  float?: { x: number; y: number }
  offset?: { x: number; y: number }
  pic?: string
  pw?: number
  ratio?: number
  below?: boolean
  shape?: number
  border?: string
  borderW?: number
  dashed?: boolean
  font?: string
  italic?: boolean
  strike?: boolean
  underline?: boolean
  vertical?: boolean
  align?: number
  branch?: string
  branchW?: number
  branchDash?: boolean
  branchStyle?: string
  alpha?: number
  width?: number
  tag?: string
  url?: string
  desc?: string
  markers?: string[]
  attachment?: { name: string; data: string }
  summary?: string
  summaryRange?: string
  groupLabel?: string
  boundaries?: { ids: string[]; title: string }[]
  layout?: number
  number?: boolean
}
export type Box = {
  topic: Topic
  x: number
  y: number
  w: number
  h: number
  d: number
  b: number
  font: number
  titleWidth?: number
  canOffset?: boolean
  lines: string[]
  rich?: { lines: RichLine[]; height: number }
  tw?: number
  th?: number
  ph?: number
  caption?: string[]
  prefix?: string
}
type Link = { a: Box; b: Box; kind: string }
export type Mark = {
  p: string
  branch: number
  alpha?: number
  fill?: boolean
  x?: number
  y?: number
  owner?: string
}
type Group = { nodes: Box[]; edges: Link[]; marks: Mark[] }
export function bounds(nodes: Box[]) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const n of nodes) {
    l = Math.min(l, n.x - n.w / 2)
    r = Math.max(r, n.x + n.w / 2)
    t = Math.min(t, n.y - n.h / 2)
    b = Math.max(b, n.y + n.h / 2)
  }
  return { l, r, t, b, w: r - l, h: b - t }
}
const shift = (g: Group, x: number, y: number) => {
  for (const mark of g.marks) {
    mark.x = (mark.x || 0) + x
    mark.y = (mark.y || 0) + y
  }
  for (const n of g.nodes) {
    n.x += x
    n.y += y
  }
}
export const captionSize = 13
export const captionStep = 19
export function nodeFontFamily(font?: string) {
  const stack = 'Arial, "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", sans-serif'
  const fallback = font === '宋体' ? '"Songti SC", ' : font === '楷体' ? '"Kaiti SC", STKaiti, ' :
    font === '黑体' ? '"Heiti SC", ' : ''
  return font && font !== 'Arial' ? '"' + font + '", ' + fallback + stack : stack
}
export const nodeSize = (t: Topic, depth: number) => t.size ?? [22, 17][depth] ?? 15
export const nodeWeight = (t: Topic, depth: number, run?: Run) =>
  (run?.bold ?? t.bold ?? depth < 2) ? 700 : 400

type RichLine = { parts: { text: string; run?: Run }[]; y: number }
type Glyph = { text: string; run?: Run; size: number; width: number; index: number }
const graphemes = new Intl.Segmenter('zh', { granularity: 'grapheme' })
let measure: CanvasRenderingContext2D | null | undefined

// Numbers, currency signs and short units travel together when they fit on a line.
function breakPoints(text: string) {
  const joined = new Uint8Array(text.length + 1)
  for (const match of text.matchAll(
    /[¥￥$+\-−]?\d+(?:[,.]\d+)*(?:[ \u00a0]?(?:[%‰元件笔次人款天月日周]|kg|ml|px))?|[A-Za-z]+/gi,
  ))
    joined.fill(1, match.index! + 1, match.index! + match[0].length)
  return joined
}

// The same text engine drives plain headings, rich spans, captions and exported SVG.
function split(
  text: string,
  font: number,
  limit: number,
  topic: Topic,
  depth: number,
  prefix = '',
  caption = false,
) {
  if (measure === undefined)
    measure = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  const family = nodeFontFamily(topic.font)
  const runs = caption ? undefined : topic.runs
  const vertical = !caption && topic.vertical
  const lines: RichLine[] = [],
    rows: string[] = []
  let height = 0,
    max = 0,
    runIndex = 0
  function setFont(size: number, run?: Run) {
    if (!measure) return
    const italic = !caption && (run?.italic ?? topic.italic)
    const weight = caption ? 400 : nodeWeight(topic, depth, run)
    measure.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + family
  }
  setFont(font)
  // Typical short titles do not require per-grapheme measurement.
  if (measure && !runs?.length && !vertical) {
    const simple = text.split(/\r\n?|\n/)
    let widest = 0
    for (const line of simple) {
      widest = Math.max(widest, measure.measureText(line).width)
      if (widest > limit) break
    }
    if (widest <= limit) return { rows: simple, w: Math.ceil(widest) }
  }

  let paragraph: Glyph[] = []
  const joined = vertical ? undefined : breakPoints(text)
  function flush() {
    let start = 0
    do {
      let end = start,
        width = 0
      while (
        end < paragraph.length &&
        (start === end || (!vertical && width + paragraph[end].width <= limit))
      ) {
        width += paragraph[end++].width
      }
      if (!vertical && end < paragraph.length) {
        const hard = end
        if (end - start >= 3 && paragraph.length - end === 1) end--
        while (
          end > start &&
          (joined![paragraph[end].index] ||
            /^[，。；、：？！）】》,.;:!?)\s]$/u.test(paragraph[end].text) ||
            /^[（【《(]$/u.test(paragraph[end - 1].text))
        )
          end--
        // A long SKU can exceed even an empty line. Always make progress.
        if (end === start) end = hard
      }
      const parts: RichLine['parts'] = []
      let tallest = 0,
        row = ''
      width = 0
      for (let i = start; i < end; i++) {
        const g = paragraph[i]
        width += g.width
        tallest = Math.max(tallest, g.size)
        row += g.text
        if (runs?.length) {
          const prev = parts.at(-1)
          if (prev && prev.run === g.run) prev.text += g.text
          else parts.push({ text: g.text, run: g.run })
        }
      }
      rows.push(row)
      max = Math.max(max, width)
      if (runs?.length) {
        const lineFont = tallest || font
        lines.push({ parts, y: height + lineFont * 1.075 })
        height += lineFont * 1.45
      }
      start = end
    } while (start < paragraph.length)
    paragraph = []
  }
  let lastRun: Run | undefined
  for (const { index, segment: ch } of graphemes.segment(text)) {
    if (ch === '\n' || ch === '\r\n' || ch === '\r') {
      flush()
      continue
    }
    const pos = index - prefix.length
    while (runs && runIndex < runs.length && pos >= runs[runIndex].end) runIndex++
    const r = runs?.[runIndex],
      run = r && r.start <= pos ? r : undefined
    const size = run?.size ?? font
    if (run !== lastRun) setFont(size, run)
    lastRun = run
    const width = measure
      ? measure.measureText(ch).width
      : size * (ch.charCodeAt(0) > 255 ? 1 : /[MW@]/.test(ch) ? 0.94 : 0.59)
    paragraph.push({ text: ch, run, size, width, index })
  }
  flush()
  for (const line of lines) line.y -= height / 2
  return { rows, w: Math.ceil(max), rich: lines.length ? { lines, height } : undefined }
}

export const supportsOffsets = (k: number) => k >= 0 && k <= 7
export function layout(root: Topic, k: number, horizontal = 54, vertical = 22, align = false) {
  const originals = new Map<string, Topic>()
  const floaters: Topic[] = [],
    summaries: { item: Topic; parent: Topic }[] = []
  function strip(n: Topic): Topic {
    originals.set(n.id, n)
    if (n.fold) return { ...n, c: [] }
    const c: Topic[] = []
    for (const child of n.c) {
      if (child.float) floaters.push(strip(child))
      else if (child.summary) {
        const item = strip(child)
        summaries.push({ item, parent: n })
      } else c.push(strip(child))
    }
    return { ...n, c }
  }
  const graph = build(strip(root), k, horizontal, vertical, align)
  function add(part: Group, x: number, y: number, d: number) {
    shift(part, x, y)
    for (const n of part.nodes) {
      n.d += d
      graph.nodes.push(n)
    }
    graph.edges.push(...part.edges)
    graph.marks.push(...part.marks)
  }
  for (const t of floaters)
    add(build(t, t.layout ?? 0, horizontal, vertical, align, 1), t.float!.x, t.float!.y, 1)
  const visible = new Map(graph.nodes.map((n) => [n.topic.id, n]))
  // Only the rendered boxes move. Stored offsets stay relative to the automatic
  // positions, so changing the text or moving an ancestor keeps branches together.
  if (supportsOffsets(k)) {
    const movedLayouts = new Map<string, { x: number; y: number }>()
    function place(t: Topic, x: number, y: number, enabled: boolean, mode = k, mirror = false, parent?: Box) {
      const box = visible.get(t.id)
      if (!box || t.float || t.summary) return
      const ox = box.x,
        oy = box.y
      if (t !== root && t.layout != null) {
        // An explicitly chosen sub-layout keeps its direction and internal marks.
        mode = t.layout
        mirror = false
        if (!supportsOffsets(mode)) {
          if (enabled && (x || y)) movedLayouts.set(t.id, { x, y })
          enabled = false
        }
      }
      if (enabled && t !== root) {
        box.canOffset = true
        // Mirror only this branch's automatic spacing after crossing its
        // parent. Descendants' own manual offsets still use canvas coordinates.
        if (t.offset && parent && t.layout == null && mode !== 4) {
          const axis = mode < 4 ? 'x' : 'y'
          const before = box[axis] + (axis === 'x' ? x : y) - parent[axis]
          if (before * (before + t.offset[axis]) < 0) mirror = !mirror
        }
        x += t.offset?.x ?? 0
        y += t.offset?.y ?? 0
      }
      box.x += x
      box.y += y
      if (!t.fold)
        for (const child of t.c) {
          const b = visible.get(child.id)
          if (!b) continue
          const dx = mirror && mode < 4 ? 2 * (ox - b.x) : 0
          const dy = mirror && mode > 4 ? 2 * (oy - b.y) : 0
          place(child, x + dx, y + dy, enabled, mode, mirror, box)
        }
    }
    place(root, 0, 0, true)
    for (const mark of graph.marks) {
      const delta = mark.owner && movedLayouts.get(mark.owner)
      if (!delta) continue
      mark.x = (mark.x ?? 0) + delta.x
      mark.y = (mark.y ?? 0) + delta.y
    }
  }
  for (const { item, parent } of summaries.reverse()) {
    const owner = visible.get(parent.id)
    if (!owner || parent.fold) continue
    const regular = parent.c.filter((t) => !t.summary && !t.float)
    const indices = item.summaryRange?.match(/^\((\d+),\s*(\d+)\)$/)
    const group =
      indices && +indices[1] < regular.length ? regular.slice(+indices[1], +indices[2] + 1) : regular
    const members: Box[] = []
    function gather(n: Topic) {
      const b = visible.get(n.id)
      if (!b || n.float) return
      members.push(b)
      if (!n.fold) n.c.forEach(gather)
    }
    group.forEach(gather)
    const box = bounds(members.length ? members : [owner])
    const mid = (box.t + box.b) / 2,
      sign = (box.l + box.r) / 2 < owner.x - 1 ? -1 : 1
    const edge = sign > 0 ? box.r + 8 : box.l - 8
    const part = build(item, sign > 0 ? 0 : 3, horizontal, vertical, align, 1)
    const z = bounds(part.nodes)
    let start = edge + sign * 34
    for (const n of graph.nodes) {
      if (n.y + n.h / 2 < mid + z.t - 8 || n.y - n.h / 2 > mid + z.b + 8) continue
      start = sign > 0 ? Math.max(start, n.x + n.w / 2 + 14) : Math.min(start, n.x - n.w / 2 - 14)
    }
    add(part, start - (sign > 0 ? z.l : z.r), mid, 1)
    for (const n of part.nodes) visible.set(n.topic.id, n)
    const x = edge + sign * 10
    graph.marks.push({
      p:
        'M' +
        edge +
        ',' +
        box.t +
        ' Q' +
        x +
        ',' +
        box.t +
        ' ' +
        x +
        ',' +
        (box.t + 10) +
        ' V' +
        (mid - 6) +
        ' Q' +
        x +
        ',' +
        mid +
        ' ' +
        (x + 6 * sign) +
        ',' +
        mid +
        ' H' +
        start +
        ' M' +
        edge +
        ',' +
        box.b +
        ' Q' +
        x +
        ',' +
        box.b +
        ' ' +
        x +
        ',' +
        (box.b - 10) +
        ' V' +
        (mid + 6) +
        ' Q' +
        x +
        ',' +
        mid +
        ' ' +
        (x + 6 * sign) +
        ',' +
        mid,
      branch: owner.b,
    })
  }
  for (const b of graph.nodes) b.topic = originals.get(b.topic.id)!
  return graph
}
function build(
  root: Topic,
  k: number,
  horizontal: number,
  vertical: number,
  align: boolean,
  depth = 0,
  inheritedOrder?: Map<string, string>,
) {
  const order = inheritedOrder ?? new Map<string, string>()
  function number(t: Topic, base = '') {
    t.c.forEach((c, i) => {
      const prefix = t.number || base ? base + (i + 1) + '.' : ''
      if (prefix) order.set(c.id, prefix + ' ')
      number(c, prefix)
    })
  }
  if (!inheritedOrder) number(root)
  const dx = horizontal,
    dy = vertical
  function make(topic: Topic, d: number, b: number): Box {
    const level = depth + d
    const font = nodeSize(topic, level)
    const prefix = order.get(topic.id) || ''
    const value = prefix + topic.t
    const { rows, w, rich } = split(value, font, topic.width || 235, topic, level, prefix)
    const meta = [
      topic.tag,
      topic.desc,
      topic.url ? '↗ ' + (topic.product ? '商品链接' : topic.url.length > 28 ? '打开链接' : topic.url) : '',
      topic.attachment ? '附件 · ' + topic.attachment.name : '',
      topic.markers?.join(' '),
    ]
      .filter(Boolean)
      .join('\n')
    const { rows: caption, w: metaWidth } = meta
      ? split(meta, captionSize, topic.width || 246, topic, level, '', true)
      : { rows: [], w: 0 }
    const extras = (topic.icon != null ? 25 : 0) + (topic.task != null ? 21 : 0) + (topic.note ? 21 : 0)
    const pw = topic.pic ? topic.pw || 150 : 0,
      ph = pw ? pw / (topic.ratio || 1) + 10 : 0
    let width =
      Math.max(44, Math.ceil(w) + extras, topic.width || 0, pw, metaWidth) +
      (level === 0 ? 44 : level === 1 ? 34 : 20)
    let height =
      Math.ceil(rich?.height ?? rows.length * font * 1.45) +
      (level === 0 ? 30 : level === 1 ? 21 : 11) +
      ph +
      (meta ? caption.length * captionStep + 5 : 0)
    const tw = width,
      th = height
    const shape = topic.shape ?? 0
    if (shape === 6) width = height = Math.hypot(width, height)
    else if (shape === 4 || shape === 19 || shape === 21 || shape === 24) {
      width *= 1.83
      height *= 1.97
    } else if (shape === 2) {
      width *= 1.32
      height *= 1.38
    } else if (shape > 6 && shape !== 18) {
      width *= 1.5
      height *= 1.34
    }
    return {
      x: 0,
      y: 0,
      w: width,
      h: height,
      tw,
      th,
      d,
      b,
      topic,
      font,
      titleWidth: w,
      lines: rows,
      rich,
      ph,
      caption: meta ? caption : [],
      prefix,
    }
  }
  const group = (n: Box): Group => ({ nodes: [n], edges: [], marks: [] })
  function merge(g: Group, sub: Group, kind = 'curve') {
    if (kind) g.edges.push({ a: g.nodes[0], b: sub.nodes[0], kind })
    g.nodes.push(...sub.nodes)
    g.edges.push(...sub.edges)
    g.marks.push(...sub.marks)
  }
  const kids = (n: Topic) => (n.fold ? [] : n.c)
  function tree(n: Box, horiz: boolean, sign: number, kind: string, side = 0): Group {
    const g = group(n)
    const dir = n.topic.layout
    if (n.d && dir != null && dir >= 0 && dir < layouts.length) {
      const sub = build(n.topic, dir, dx, dy, align, depth + n.d, order)
      if (!supportsOffsets(dir)) for (const mark of sub.marks) mark.owner = n.topic.id
      for (const item of sub.nodes) {
        item.d += n.d
        item.b = n.b
      }
      return sub
    }
    const subs = kids(n.topic).map((c, i) => tree(make(c, n.d + 1, n.d ? n.b : i), horiz, sign, kind, side))
    arrange(g, subs, horiz, sign, kind, side)
    return g
  }
  function arrange(g: Group, subs: Group[], horiz: boolean, sign: number, kind: string, side = 0) {
    const n = g.nodes[0],
      gap = horiz ? (n.d ? dy : dy + 49) : Math.max(16, dx * 0.6)
    const boxes = subs.map((s) => bounds(s.nodes))
    const depthExtents = subs.map((s) => (horiz ? s.nodes[0].w : s.nodes[0].h))
    const span = boxes.reduce((v, b) => v + (horiz ? b.h : b.w) + gap, -gap)
    let off = -span / 2
    if (side) off = side === 1 ? 0 : -span
    subs.forEach((sub, i) => {
      const z = boxes[i]
      const along =
        sign *
          ((horiz ? n.w : n.h) / 2 +
            (horiz ? dx : dy + 36) +
            (align ? (Math.max(...depthExtents) - depthExtents[i]) / 2 : 0)) -
        (sign > 0 ? (horiz ? z.l : z.t) : horiz ? z.r : z.b)
      const cross = off - (horiz ? z.t : z.l)
      shift(sub, horiz ? along : cross, horiz ? cross : along)
      merge(g, sub, kind + (horiz ? 'H' : 'V'))
      off += (horiz ? z.h : z.w) + gap
    })
  }
  const center = make(root, 0, -1),
    g = group(center)
  const branches = kids(root).map((c, i) => make(c, 1, i))
  const mark = (p: string, branch = -1, alpha = 1, fill = false) => g.marks.push({ p, branch, alpha, fill })
  if (k === 4) {
    const columns = branches.map((b) => {
      if (b.topic.layout != null) return tree(b, true, 1, 'elbow')
      const column = group(b)
      let top = b.h / 2 + dy
      for (const child of kids(b.topic)) {
        const sub = tree(make(child, 2, b.b), true, 1, 'elbow'),
          z = bounds(sub.nodes)
        shift(sub, dx * 0.4 - z.l, top - z.t)
        merge(column, sub, 'org')
        top += z.h + dy
      }
      return column
    })
    arrange(g, columns, false, 1, 'elbow')
    return g
  }
  if ([0, 2, 3, 5, 6].includes(k))
    return tree(center, k < 4, [3, 6].includes(k) ? -1 : 1, k === 2 ? 'brace' : k === 4 ? 'elbow' : 'curve')
  if (k === 1 || k === 7) {
    for (const s of [1, -1]) {
      const subs = branches
        .filter((_, i) => (i % 2 === 0) === (s === 1))
        .map((b) => tree(b, k === 1, s, 'curve'))
      arrange(g, subs, k === 1, s, 'curve')
    }
  } else if (k === 16 || k === 17) {
    const dir = k === 16 ? 1 : -1
    center.w += 32
    center.h += 22
    let cursor = center.w / 2 + dx
    const place = (b: Box, sign: number) => {
      const parts = kids(b.topic).map((c) => tree(make(c, 2, b.b), true, dir, 'elbow'))
      const cells = parts.map((s) => bounds(s.nodes))
      // A branch may be taller than the old fixed headroom (image, metrics or rich text).
      const reach = cells.reduce((acc, z) => acc + z.h + dy, dy + Math.max(50, 14 + b.h / 2))
      const anchor = cursor + b.w / 2
      b.x = dir * anchor
      b.y = sign * reach
      g.nodes.push(b)
      const at = anchor + reach * 0.47
      mark('M' + b.x + ',' + b.y + ' L' + dir * at + ',0', b.b)
      let y = dy + 14,
        end = Math.max(anchor + b.w / 2, at)
      parts.forEach((p, i) => {
        const z = cells[i],
          cy = sign * (y + z.h / 2),
          x = at - Math.abs(cy) * 0.47
        shift(p, dir * (x + dx * 0.55) - (dir > 0 ? z.l : z.r), cy - (z.b + z.t) / 2)
        const first = p.nodes[0]
        mark('M' + dir * (at - Math.abs(first.y) * 0.47) + ',' + first.y + ' H' + first.x, b.b)
        merge(g, p, '')
        y += z.h + dy
        end = Math.max(end, x + dx * 0.55 + z.w)
      })
      return end
    }
    for (let i = 0; i < branches.length; i += 2) {
      const top = place(branches[i], -1)
      cursor += 40
      const bottom = branches[i + 1] ? place(branches[i + 1], 1) : top
      cursor = Math.max(top, bottom) + dx
    }
    if (branches.length) {
      mark('M0,0 H' + cursor * dir)
      mark(
        'M' +
          cursor * dir +
          ',0 q' +
          10 * dir +
          ',-30 ' +
          42 * dir +
          ',-34 q0,30 ' +
          -42 * dir +
          ',34 q' +
          10 * dir +
          ',30 ' +
          42 * dir +
          ',34 q0,-30 ' +
          -42 * dir +
          ',-34',
        -1,
        1,
        true,
      )
    }
  } else if ((k >= 8 && k <= 15) || k >= 31) {
    const paired = k >= 35
    const hor = [8, 9, 11, 13, 16, 17, 33, 34, 37, 38].includes(k)
    const sign = [11, 12, 17, 32, 33, 36, 37].includes(k) ? -1 : 1
    const cross = k >= 31
    let cursor = (hor ? center.w : center.h) / 2 + (hor ? dx : dy + 35)
    const axis = (p: number, q: number) => (hor ? [sign * p, q] : [q, sign * p])
    const dot = (p: number, q: number) => axis(p, q).join(',')
    const series = branches.map((b, i) => {
      const dir = k === 8 ? 1 : k === 14 ? -1 : k === 15 ? 1 : k === 13 ? -1 : i % 2 ? 1 : -1
      const sub = tree(b, !hor, dir, cross ? 'elbow' : 'curve')
      return { dir, sub, z: bounds(sub.nodes) }
    })
    if (k === 8) {
      const cols = Math.min(3, Math.max(1, Math.ceil((series.length + 1) / 2)))
      // A local left/right or inverted layout can extend entirely to one side
      // of its time point. Reserve both sides of the anchor independently.
      const left = Math.max(center.w / 2, ...series.map(({ sub, z }) => sub.nodes[0].x - z.l))
      const right = Math.max(center.w / 2, ...series.map(({ sub, z }) => z.r - sub.nodes[0].x))
      const above = Math.max(center.h / 2, ...series.map(({ sub, z }) => sub.nodes[0].y - z.t))
      const below = Math.max(center.h / 2, ...series.map(({ sub, z }) => z.b - sub.nodes[0].y))
      const cw = left + right + dx
      const ch = above + below + dy + 32
      let last = center
      series.forEach(({ sub, z }, i) => {
        const row = Math.floor((i + 1) / cols),
          col = (i + 1) % cols
        const x = (row % 2 ? cols - 1 - col : col) * cw,
          y = row * ch
        shift(sub, x - sub.nodes[0].x, y - sub.nodes[0].y)
        const b = sub.nodes[0]
        if (col === 0) {
          const side = row % 2 ? 1 : -1,
            turn = x + (side === 1 ? right : -left) + (side * dx) / 2
          mark(
            'M' +
              last.x +
              ',' +
              last.y +
              ' H' +
              (turn - side * 22) +
              ' q' +
              side * 22 +
              ',0 ' +
              side * 22 +
              ',22 V' +
              (y - 22) +
              ' q0,22 ' +
              -side * 22 +
              ',22 H' +
              x,
          )
        } else mark('M' + last.x + ',' + last.y + ' H' + x)
        merge(g, sub, '')
        last = b
      })
    } else {
      for (let i = 0; i < series.length; i += paired ? 2 : 1) {
        const slice = series.slice(i, i + (paired ? 2 : 1))
        const width = Math.max(...slice.map(({ z }) => (hor ? z.w : z.h)))
        const at = cursor + width / 2
        slice.forEach(({ dir, sub, z }) => {
          const lift = dy + 40
          const along = at - ((hor ? z.l + z.r : z.t + z.b) / 2) * sign
          const off = dir * lift - (dir === 1 ? (hor ? z.t : z.l) : hor ? z.b : z.r)
          shift(sub, ...(axis(along, off) as [number, number]))
          const b = sub.nodes[0]
          const base = at
          mark('M' + dot(base, 0) + ' L' + b.x + ',' + b.y, b.b)
          if (!cross) mark('M' + dot(base - 4, 0) + ' a4,4 0 1,0 8,0 a4,4 0 1,0 -8,0', b.b, 1, true)
          merge(g, sub, '')
        })
        cursor += width + (hor ? dx : dy + 30)
      }
      if (series.length) {
        mark('M0,0 L' + dot(cursor, 0))
        if (!cross) mark('M' + dot(cursor - 8, -5) + ' L' + dot(cursor, 0) + ' L' + dot(cursor - 8, 5))
      }
    }
  } else if (k >= 18 && k <= 25) {
    const hor = k >= 22,
      name = layouts[k]
    const sx = name.includes('左') ? -1 : 1,
      sy = name.includes('上') ? -1 : 1
    const dir = hor ? sx : sy,
      side = hor ? sy : sx
    let cursor = (hor ? center.w : center.h) / 2 + (hor ? dx : dy + 28)
    for (const b of branches) {
      const sub = tree(b, !hor, side, 'elbow'),
        z = bounds(sub.nodes)
      const along = dir * cursor - (dir > 0 ? (hor ? z.l : z.t) : hor ? z.r : z.b)
      const off = side * (hor ? dy + 44 : dx + 32) - (side > 0 ? (hor ? z.t : z.l) : hor ? z.b : z.r)
      shift(sub, hor ? along : off, hor ? off : along)
      mark('M0,0 ' + (hor ? 'H' + b.x + ' V' + b.y : 'V' + b.y + ' H' + b.x), b.b)
      merge(g, sub, '')
      cursor += hor ? z.w + dx : z.h + dy
    }
  } else if (k === 27) {
    const cols: number[] = []
    const collect = (n: Box): number => {
      cols[n.d] = Math.max(cols[n.d] || 0, n.w + dx)
      const sub = kids(n.topic).map((t, i) => make(t, n.d + 1, n.d ? n.b : i))
      const height = Math.max(
        n.h + dy,
        sub.reduce((h, c) => h + collect(c), 0),
      )
      cells.set(n, { sub, height })
      return height
    }
    const cells = new Map<Box, { sub: Box[]; height: number }>()
    collect(center)
    const width = cols.slice(1).reduce((a, b) => a + b, 0) || center.w + dx
    const row = (n: Box, x: number, y: number, h: number) => {
      const sub = cells.get(n)!.sub,
        w = sub.length ? cols[n.d] : width / 2 - x
      n.x = x + w / 2
      n.y = y + h / 2
      g.nodes.push(n)
      mark('M' + x + ',' + y + 'h' + w + 'v' + h + 'h-' + w + 'Z', n.b, 0.54)
      if (n.d % 2) mark('M' + x + ',' + y + 'h' + w + 'v' + h + 'h-' + w + 'Z', n.b, 0.055, true)
      let off = y
      sub.forEach((ch, i) => {
        const step = i === sub.length - 1 ? y + h - off : cells.get(ch)!.height
        row(ch, x + w, off, step)
        off += step
      })
    }
    center.w = Math.max(center.w, width)
    let top = center.h / 2
    for (const n of cells.get(center)!.sub) {
      const h = cells.get(n)!.height
      row(n, -width / 2, top, h)
      top += h
    }
  } else if (k === 26) {
    const cols = k === 26 ? Math.max(1, Math.ceil(Math.sqrt(branches.length))) : 1
    const subs = branches.map((b) => tree(b, false, 1, 'elbow'))
    const cells = subs.map((s) => bounds(s.nodes))
    const cw = Math.max(center.w, ...cells.map((z) => z.w)) + dx
    let top = center.h / 2 + dy + 10
    for (let i = 0; i < subs.length; i += cols) {
      const ch = Math.max(...cells.slice(i, i + cols).map((z) => z.h)) + dy + 16
      subs.slice(i, i + cols).forEach((sub, j) => {
        const z = cells[i + j],
          left = (j - cols / 2) * cw
        shift(sub, left + cw / 2 - (z.l + z.r) / 2, top + ch / 2 - (z.t + z.b) / 2)
        mark('M' + left + ',' + top + 'h' + cw + 'v' + ch + 'h-' + cw + 'Z', i + j, 0.085, true)
        mark('M' + left + ',' + top + 'h' + cw + 'v' + ch + 'h-' + cw + 'Z', i + j, 0.45)
        merge(g, sub, '')
      })
      top += ch
    }
  } else {
    const weight = (t: Topic): number =>
      Math.max(
        1,
        kids(t).reduce((v, c) => v + weight(c), 0),
      )
    const total = weight(root)
    const radial = (n: Box, start: number, end: number, r: number) => {
      let cur = start
      kids(n.topic).forEach((c, i) => {
        const sub = make(c, n.d + 1, n.d ? n.b : i),
          next = cur + ((end - start) * weight(c)) / weight(n.topic)
        const a = (cur + next) / 2
        if (k === 30) {
          sub.w = sub.h = Math.hypot(sub.w, sub.h) + 4
        }
        sub.x = Math.cos(a) * r
        sub.y = Math.sin(a) * r
        g.nodes.push(sub)
        if (k === 30) g.edges.push({ a: n, b: sub, kind: 'straight' })
        if (k === 28) {
          const p = (v: number, rr: number) => [Math.cos(v) * rr, Math.sin(v) * rr].join(',')
          const hi = r + step / 2,
            lo = r - step / 2,
            flag = next - cur > Math.PI ? 1 : 0
          mark(
            'M' +
              p(cur, lo) +
              'L' +
              p(cur, hi) +
              'A' +
              hi +
              ',' +
              hi +
              ' 0 ' +
              flag +
              ' 1 ' +
              p(next - 0.001, hi) +
              ' L' +
              p(next - 0.001, lo) +
              ' A' +
              lo +
              ',' +
              lo +
              ' 0 ' +
              flag +
              ' 0 ' +
              p(cur, lo) +
              'Z',
            sub.b,
            0.17,
            true,
          )
          mark(
            'M' +
              p(cur, lo) +
              'L' +
              p(cur, hi) +
              ' A' +
              hi +
              ',' +
              hi +
              ' 0 ' +
              flag +
              ' 1 ' +
              p(next - 0.001, hi),
            sub.b,
            0.66,
          )
        }
        radial(sub, cur, next, r + step)
        cur = next
      })
    }
    function widest(t: Topic, d: number): number {
      const n = make(t, d, 0)
      return Math.max(Math.hypot(n.w, n.h), ...kids(t).map((c) => widest(c, d + 1)))
    }
    const step = Math.max(...kids(root).map((c) => widest(c, 1)), 100) * (k === 30 ? 1.38 : 1) + dy + 8
    const radius = Math.max(
      (Math.hypot(center.w, center.h) + step) / 2 + 12,
      step / (2 * Math.sin(Math.PI / Math.max(2, total))) - step * 0.8,
      ...kids(root).map((c) => step / (2 * Math.sin(Math.PI * Math.min(0.5, weight(c) / total)))),
    )
    radial(center, -Math.PI / 2, Math.PI * 1.5, radius)
    if (k === 29)
      for (const d of new Set(g.nodes.map((n) => n.d))) {
        const r = radius + (d - 0.5) * step
        mark(
          'M-' +
            r +
            ',0 a' +
            r +
            ',' +
            r +
            ' 0 1,0 ' +
            2 * r +
            ',0 a' +
            r +
            ',' +
            r +
            ' 0 1,0 -' +
            2 * r +
            ',0',
          d,
          0.4,
        )
      }
  }
  return g
}
export function path(a: Box, b: Box, kind: string, style: string) {
  const x = a.x,
    y = a.y,
    X = b.x,
    Y = b.y
  const gapX = Math.abs(X - x) - (a.w + b.w) / 2
  const gapY = Math.abs(Y - y) - (a.h + b.h) / 2
  const moved = b.canOffset && b.topic.offset
  const mid = (x + X) / 2,
    midY = (y + Y) / 2
  // After a manual move, switch attachment sides if the original pair of
  // edges no longer face each other. Keep the automatic route everywhere else.
  const horizontal =
    moved && (gapX < 0 || gapY < 0)
      ? gapX >= 0
      : kind.endsWith('H') || (!kind.endsWith('V') && gapX >= 0 && gapY < 0)
  const sx = Math.sign(X - x),
    sy = Math.sign(Y - y)
  const u = x + (sx * a.w) / 2,
    v = X - (sx * b.w) / 2,
    r = y + (sy * a.h) / 2,
    s = Y - (sy * b.h) / 2
  if (kind === 'org' && (!moved || (gapY >= 0 && Math.abs(X - x) > b.w / 2)))
    return 'M' + x + ',' + r + 'V' + Y + 'H' + v
  if (kind === 'straight' || style === '直线') return 'M' + x + ',' + y + ' L' + X + ',' + Y
  const m = (u + v) / 2,
    o = (r + s) / 2
  if (kind.startsWith('brace') && horizontal) {
    const t = Math.min(Math.abs(v - u) * 0.44, 18, Math.abs(Y - y) / 2)
    return (
      'M' +
      u +
      ',' +
      y +
      ' Q' +
      m +
      ',' +
      y +
      ' ' +
      m +
      ',' +
      (y + t * sy) +
      ' V' +
      (Y - t * sy) +
      ' Q' +
      m +
      ',' +
      Y +
      ' ' +
      v +
      ',' +
      Y
    )
  }
  if (style === '圆角折线') {
    const t = Math.min(
      12,
      Math.abs(X - x) / 2,
      Math.abs(Y - y) / 2,
      horizontal ? Math.abs(m - u) : Math.abs(o - r),
    )
    return horizontal
      ? 'M' +
          u +
          ',' +
          y +
          ' H' +
          (m - sx * t) +
          ' Q' +
          m +
          ',' +
          y +
          ' ' +
          m +
          ',' +
          (y + sy * t) +
          ' V' +
          (Y - sy * t) +
          ' Q' +
          m +
          ',' +
          Y +
          ' ' +
          (m + sx * t) +
          ',' +
          Y +
          ' H' +
          v
      : 'M' +
          x +
          ',' +
          r +
          ' V' +
          (o - sy * t) +
          ' Q' +
          x +
          ',' +
          o +
          ' ' +
          (x + sx * t) +
          ',' +
          o +
          ' H' +
          (X - sx * t) +
          ' Q' +
          X +
          ',' +
          o +
          ' ' +
          X +
          ',' +
          (o + sy * t) +
          ' V' +
          s
  }
  if (kind.startsWith('elbow') || kind === 'org' || style === '折线')
    return horizontal
      ? 'M' + u + ',' + y + 'H' + m + 'V' + Y + 'H' + v
      : 'M' + x + ',' + r + 'V' + o + 'H' + X + 'V' + s
  return horizontal
    ? 'M' + u + ',' + y + ' C' + m + ',' + y + ' ' + m + ',' + Y + ' ' + v + ',' + Y
    : 'M' + x + ',' + r + ' C' + x + ',' + o + ' ' + X + ',' + o + ' ' + X + ',' + s
}
