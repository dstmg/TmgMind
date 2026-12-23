import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { setMapLevel } from './levels292'
import { isMac, macTrackpad, shortcut } from './macInput'
import { macApp, downloadName, saveMacFile } from './macFiles'
import { FontPanel292 } from './FontPanel292'
import {
  applyFont,
  availableFonts,
  fontLabel,
  fontAvailable,
  fontPrefs,
  fontTree,
  inlineRasterFonts,
  localFonts,
  restoreFonts,
} from './fonts292'
import { FindPanel } from './FindPanel'
import { AIChat } from './AIChat'
import { MessageSquareText } from 'lucide-react'
import { AuthorLetter } from './AuthorLetter'
import { type Grab, branchIds, dragPosition, previewGraph } from './drag29'
import { SheetTabs } from './SheetTabs'
import { duplicate, planRefresh, topLevel, type RefreshPlan, type Clip } from './workflow28'
import { Dialog28, type Version, type Overlay } from './workspace28'
import { exportExcel } from './excel28'
import {
  History,
  Presentation,
  ArrowUpRight,
  ChevronLeft as Prev28,
  ChevronRight as Next28,
} from 'lucide-react'
import { Commerce } from './commerce-panel'
import { enrich } from './commerce'
import { Outline, Tasks, OutlineAction } from './WorkPanels'
import { ImportDialog, ImportRequest, Mode } from './ImportDialog'
import { RichEditor } from './RichEditor'
import { remapRuns } from './rich'
import { ListTodo, Store, Sheet, ClipboardPaste, FileDown, CornerUpLeft } from 'lucide-react'
import { useControls } from './controls'

import {
  Hand,
  Paperclip,
  Move,
  TextCursorInput,
  FileUp,
  Layers3,
  Tags,
  Trash,
  PlusSquare,
  Stamp,
  Scissors,
  Clipboard,
  Combine,
} from 'lucide-react'
import { importMap, exportMap, sheetsOf, current, dimensions, decode, encode } from './xmind'
import { Relation, Pair, Page } from './data'
import { Connector } from './relation'
import { ShapeGrid } from './shapes'
import { storageKey, connect, persist, readCache } from './cache'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Network,
  Workflow,
  FilePlus2,
  FolderOpen,
  Undo2,
  Redo2,
  Download,
  Save,
  Maximize,
  Minimize,
  PanelsTopLeft,
  ListTree,
  Search,
  Keyboard,
  Scan,
  Plus,
  Minus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  GitBranch,
  GitFork,
  SquareDashed,
  Waypoints,
  StickyNote,
  ListChecks,
  Trash2,
  ArrowUp,
  MoreHorizontal,
  PanelRight,
  FileText,
  Image,
  Palette,
  MousePointer2,
  PenLine,
  LayoutGrid,
  Focus,
  CheckCircle2,
  LayoutPanelLeft,
  Settings2,
  Ellipsis,
  ShoppingBag,
  ChevronUp,
  Type,
  Link2,
  SquarePlus,
  SquareArrowUp,
  SquareArrowRight,
  SquareArrowDown,
  Map as MapIcon,
  FileJson,
  Copy,
  AlignLeft,
  Highlighter,
  LucideIcon,
} from 'lucide-react'
import { layout, layouts, common, categories, bounds, path, Topic, Box } from './layout'
import { seed, templates, Doc, all, clean, themes, topic, uid } from './data'
import { Mini, extent, symbols, colorFor, RenderNode, Boundaries } from './views'
let initial: Doc = seed(),
  historyItems: Doc[] = [],
  cacheProblem = false
type Action = [string, LucideIcon, () => void, boolean?, string?]
type HistoryStep = { doc: Doc; resetChat: boolean; refit?: boolean }
const panKey = 'tmgmind-2.9.left-pan'
function savedPanMode() {
  try {
    return localStorage.getItem(panKey) === '1'
  } catch {
    return false
  }
}
function Actions({ items }: { items: Action[] }) {
  return (
    <>
      {items.map(([name, Icon, cb, disabled, key]) => (
        <button key={name} disabled={disabled} onClick={cb}>
          <Icon size={16} />
          <span className="menu-label29">{name}</span>
          {key && <small>{shortcut(key)}</small>}
        </button>
      ))}
    </>
  )
}
// Cache only geometry and visuals. Read handlers at event time so selection,
// formatting and edits always see the most recently committed document.
type NodeActions = {
  click: (id: string, ctrl: boolean) => void
  edit: (id: string) => void
  change: (attrs: Partial<Topic>, id: string) => void
  note: (id: string) => void
  link: (topic: Topic) => void
  preview: (pic: string) => void
}
const TopicView = React.memo(function TopicView({
  n,
  doc,
  scale,
  active,
  moving,
  actions,
}: {
  n: Box
  doc: Doc
  scale: number
  active: boolean
  moving: boolean
  actions: React.RefObject<NodeActions>
}) {
  const t = n.topic
  return (
    <g
      className={moving ? 'moving29' : undefined}
      onClick={(e) => actions.current.click(t.id, e.ctrlKey || e.metaKey)}
      onDoubleClick={() => actions.current.edit(t.id)}
    >
      <RenderNode
        doc={doc}
        n={n}
        active={active}
        onFold={() => actions.current.change({ fold: !t.fold }, t.id)}
        onTask={() => actions.current.change({ task: !t.task }, t.id)}
        onNote={() => actions.current.note(t.id)}
        onResize={(pw) => actions.current.change({ pw }, t.id)}
        scale={scale}
        onPreview={() => actions.current.preview(t.pic!)}
        onLink={() => actions.current.link(t)}
      />
    </g>
  )
})
const BranchLine = React.memo(function BranchLine({
  a,
  b,
  kind,
  doc,
}: {
  a: Box
  b: Box
  kind: string
  doc: Doc
}) {
  return (
    <path
      d={path(a, b, kind, b.topic.branchStyle || doc.line)}
      stroke={b.topic.branch || colorFor(doc, b)[b.d === 1 ? 1 : 5]}
      strokeDasharray={b.topic.branchDash ? '7 4' : undefined}
      fill="none"
      strokeWidth={b.topic.branchW ?? (b.d === 1 ? 2.3 : 1.65)}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
})

function App() {
  const [box28, setBox28] = useState<Overlay>()
  const [versions, versionsSet] = useState<Version[]>([])
  const [deck, setDeck] = useState<{ i: number; wide: boolean } | null>(null)
  const [alignGuide, guide] = useState<{ x?: number; y?: number }>({})
  const checkpoints = useRef<Version[]>([])
  const pendingJump = useRef('')
  const [preview, view] = useState('')
  const [doc, set] = useState<Doc>(initial)
  const [fontsOpen, showFonts] = useState(false)
  const [fontEpoch, refreshFonts] = useState(0)
  const [fitEpoch, fitNext] = useState(0)
  const [aiSession, setAiSession] = useState(0)
  const [aiTopicRequest, setAiTopicRequest] = useState(0)
  const [recent, recents] = useState(historyItems)
  const [panMode, setHand] = useState(savedPanMode),
    [mini, mapOn] = useState(false),
    [rel, relation] = useState(-1),
    [busy, loading] = useState(false),
    [paint, brush] = useState<Partial<Topic> | null>(null)
  // The format brush temporarily needs the next left click, even in hand mode.
  const hand = panMode && !paint
  const [multi, multiple] = useState<string[]>([]),
    [ghost, ghostAt] = useState<{ x: number; y: number; tip: string; blocked: boolean } | null>(null)
  const [pointer, point] = useState<{ x: number; y: number } | null>(null)
  const suppress = useRef(false),
    anchor = useRef({ x: 0, y: 0 }),
    clipboard = useRef<Clip | null>(null)
  const media = useRef<HTMLInputElement>(null),
    attach = useRef<HTMLInputElement>(null)
  const dragSpace = useRef(false)
  useEffect(() => {
    const el = media.current
    const resetMedia = () => {
      mediaFor.current = ''
    }
    el?.addEventListener('cancel', resetMedia)
    return () => el?.removeEventListener('cancel', resetMedia)
  }, [])
  const grab = useRef<Grab | null>(null)
  const [dropping, drop] = useState('')
  const [sel, select] = useState(''),
    [edit, editing] = useState(''),
    [link, linking] = useState(''),
    [pop, menu] = useState(''),
    [modal, dialog] = useState(''),
    [text, write] = useState('')
  const [left, L] = useState('电商工具'),
    [right, R] = useState('配色'),
    [wide, W] = useState(false),
    [query, Q] = useState(''),
    [pick, P] = useState('常用'),
    [toast, T] = useState(''),
    [saved, S] = useState(true)
  const [pos, mov] = useState({ x: 0, y: 0, z: 1 }),
    [wh, size] = useState({ w: 960, h: 720 }),
    [ctx, at] = useState<{ x: number; y: number; topicId?: string }>({ x: 0, y: 0 })
  const canvas = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null),
    drawing = useRef<SVGGElement>(null),
    file = useRef<HTMLInputElement>(null)
  const undo = useRef<HistoryStep[]>([]),
    redo = useRef<HistoryStep[]>([]),
    tm = useRef(0),
    drag = useRef<{
      x: number
      y: number
      left: number
      top: number
      pointer: number
      button: number
      node?: string
    } | null>(null),
    [pan, panning] = useState(false)
  const nodes = useMemo(() => all(doc.root), [doc.root]),
    target = nodes.find((n) => n.id === sel),
    root = doc.root
  const [scope, setScope] = useState(''),
    [commerceTab, setCommerceTab] = useState(''),
    [request, setImport] = useState<ImportRequest | null>(null)
  const mediaFor = useRef(''),
    marquee = useRef<{
      x: number
      y: number
      pointer: number
      add: boolean
      previous: string[]
      relation: number
    } | null>(null)
  const selectedIds = useMemo(() => new Set([sel, ...multi]), [sel, multi])
  useEffect(() => {
    if (isMac && svg.current)
      return macTrackpad(svg.current, mov, () => !!(grab.current || drag.current || marquee.current))
  }, [])
  const [rect, setRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null)
  const [edge, setEdge] = useState(0)
  const scoped = scope ? nodes.find((n) => n.id === scope) : undefined
  const slides = useMemo(
    () => [root, ...nodes.filter((n) => n !== root && n.c.length > 0 && !n.summary)],
    [root, nodes],
  )
  const shown = useMemo(() => {
    const display = nodes.some((n) => n.product || n.ad || n.metrics) ? enrich(root) : root
    if (deck) {
      const t = all(display).find((t) => t.id === slides[deck.i]?.id) || display
      return {
        ...t,
        fold: false,
        float: undefined,
        c: t.c.map((n) => ({ ...n, fold: true, float: undefined })),
      }
    }
    if (!scoped) return display
    const branch = all(display).find((n) => n.id === scope)!
    return { ...branch, float: undefined }
  }, [root, scoped, scope, slides, deck])
  const graph = useMemo(
    () => layout(shown, doc.k, doc.dx, doc.dy, doc.align),
    [shown, doc.k, doc.dx, doc.dy, doc.align, fontEpoch],
  )
  const panel = useControls<HTMLElement>(left + wide)
  const byID = useMemo(() => new Map(graph.nodes.map((b) => [b.topic.id, b])), [graph])
  const dropBox = byID.get(dropping)
  const curr = byID.get(sel),
    inputBox = byID.get(edit)
  function quickPosition(b: Box) {
    const x = pos.x + b.x * pos.z,
      y = pos.y + b.y * pos.z,
      h = (b.h * pos.z) / 2,
      w = (b.w * pos.z) / 2
    const offsets = [
      [x - 106, y - h - 48],
      [x - 106, y + h + 9],
      [x + w + 10, y - 18],
      [x - w - 243, y - 18],
    ]
    for (const [a, top] of offsets) {
      const left = Math.max(6, Math.min(wh.w - 239, a))
      if (top < 63 || top > wh.h - 110) continue
      if (
        !graph.nodes.some(
          (n) =>
            Math.abs(left + 116 - pos.x - n.x * pos.z) < 118 + (n.w * pos.z) / 2 &&
            Math.abs(top + 19 - pos.y - n.y * pos.z) < 21 + (n.h * pos.z) / 2,
        )
      )
        return { left, top }
    }
    return { left: Math.max(6, (wh.w - 228) / 2), top: 62 }
  }
  const palette = themes[doc.theme]
  const dims = () => {
    const layer = drawing.current
    // Fit and export measure the full scene, including all offscreen blocks.
    if (!layer) return extent(graph, doc.k)
    const clipped = layer.querySelector('.offscreen292')
    if (clipped) layer.classList.add('measure292')
    try {
      const z = layer.getBBox()
      return z.width ? { l: z.x, t: z.y, w: z.width, h: z.height } : extent(graph, doc.k)
    } finally {
      if (clipped) layer.classList.remove('measure292')
    }
  }
  function jump(e: React.PointerEvent<SVGSVGElement>) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    mov({ x: wh.w / 2 - p.x * pos.z, y: wh.h / 2 - p.y * pos.z, z: pos.z })
  }
  function fit() {
    const b = dims(),
      z = Math.max(0.015, Math.min(1.24, (wh.w - 54) / (b.w + 12), (wh.h - 145) / (b.h + 12)))
    mov({ z, x: wh.w / 2 - (b.l + b.w / 2) * z, y: (wh.h - 25) / 2 - (b.t + b.h / 2) * z })
  }
  useEffect(() => {
    const ro = new ResizeObserver((e) => {
      const { width: w, height: h } = e[0].contentRect
      size({ w, h })
    })
    ro.observe(canvas.current!)
    return () => ro.disconnect()
  }, [])
  React.useLayoutEffect(fit, [wh, doc.k, doc.dx, doc.dy, shown.id, fitEpoch])
  useEffect(() => {
    if (cacheProblem && doc === initial) {
      S(false)
      return
    }
    let active = true
    persist(storageKey, doc)
      .then(() => {
        if (active) S(true)
      })
      .catch(() => {
        if (active) S(false)
      })
    return () => {
      active = false
    }
  }, [doc])
  const moving = ghost ? grab.current : null
  const scene = useMemo(() => previewGraph(graph, byID, moving, ghost), [graph, byID, moving, ghost])
  const charCount = useMemo(() => nodes.reduce((a, n) => a + n.t.replace(/\s/g, '').length, 0), [nodes])
  const sceneBounds = useMemo(() => bounds(graph.nodes), [graph])
  const pages = useMemo(() => sheetsOf(doc), [doc])
  const versionsKey = storageKey + '-versions'
  useEffect(() => {
    void readCache(versionsKey)
      .then((a) => {
        if (!Array.isArray(a) || checkpoints.current.length) return
        const valid: Version[] = []
        for (const x of a.slice(0, 10)) {
          try {
            valid.push({ time: Number(x.time), reason: String(x.reason), doc: clean(x.doc) })
          } catch {}
        }
        checkpoints.current = valid
        versionsSet(valid)
      })
      .catch(() => say('历史版本暂时无法读取，请另存副本'))
  }, [])
  function snapshot(reason: string, source = doc) {
    if (checkpoints.current[0]?.doc === source && reason !== '手动保存') return
    const entry = { time: Date.now(), reason, doc: source }
    const next = [entry, ...checkpoints.current].slice(0, 10)
    let size = 0
    const keep = next.filter((v) => {
      size += JSON.stringify(v.doc).length
      return v === entry || size < 24 * 1024 * 1024
    })
    checkpoints.current = keep
    versionsSet(keep)
    void persist(versionsKey, keep).catch(() => say('历史记录未写入磁盘，请保存副本'))
  }
  function openVersions() {
    menu('')
    setBox28({ kind: 'history' })
  }
  function restore(entry: Version) {
    snapshot('恢复前')
    if (!commit(entry.doc, 'restore')) return
    setScope('')
    reset()
    setBox28(undefined)
    setCommerceTab('')
    say('已恢复历史版本，可撤销')
  }
  function startDeck() {
    reset()
    setHand(false)
    setDeck({ i: 0, wide })
    W(true)
  }
  function pageDeck(shift: number) {
    setDeck((d) => d && { ...d, i: Math.min(slides.length - 1, Math.max(0, d.i + shift)) })
  }
  function exitDeck() {
    if (deck) W(deck.wide)
    setDeck(null)
    requestAnimationFrame(fit)
  }
  function openLinked(id: string) {
    const p = pages.find((p) => all(p.root).some((n) => n.id === id))
    if (!p) {
      say('找不到目标节点，请重新设置跳转')
      return
    }
    if (p.root === root) focus(id)
    else {
      pendingJump.current = id
      switchSheet(p)
    }
    menu('')
  }
  useEffect(() => {
    const id = pendingJump.current
    if (id && nodes.some((n) => n.id === id)) {
      pendingJump.current = ''
      focus(id)
    }
  }, [root])
  function refreshItems(items: Topic[], name: string) {
    const preview = planRefresh(root, items, name)
    setBox28({ kind: 'refresh', preview })
  }
  function confirmRefresh(plan: RefreshPlan) {
    if (!plan.changes) return
    snapshot('刷新数据前')
    patch({ root: plan.root })
    setBox28(undefined)
    setImport(null)
    setCommerceTab('')
    reset()
    setScope('')
    say('已更新 ' + plan.changes + ' 个节点，未匹配的内容保持原样')
  }
  function switchSheet(page: Page) {
    if (page.root.id === root.id) return
    setScope('')
    commit({ ...doc, ...page, pages: pages.filter((p) => p.root.id !== page.root.id) }, 'sheet')
    reset()
  }
  function reset() {
    select('')
    linking('')
    editing('')
    relation(-1)
    multiple([])
    menu('')
    brush(null)
    cancelGesture()
    point(null)
  }
  function model(x: number, y: number) {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: (x - rect.left - pos.x) / pos.z, y: (y - rect.top - pos.y) / pos.z }
  }
  function free(
    at = { x: (wh.w / 2 - pos.x) / pos.z, y: (wh.h * 0.32 - pos.y) / pos.z },
    v?: Partial<Topic>,
  ) {
    const n = { ...typedTopic(v ? '图片' : '自由主题'), float: at, ...v }
    const overlaps = () =>
      graph.nodes.some((b) => Math.abs(b.x - at.x) < b.w / 2 + 65 && Math.abs(b.y - at.y) < b.h / 2 + 28)
    if (!v) for (let i = 0; i < 10 && overlaps(); i++) at.y += 64
    const added = mutate((r) => {
      if (r.fold) r.fold = false
      r.c.push(n)
    }, root.id)
    if (!added) return
    setScope('')
    reset()
    setHand(false)
    select(n.id)
    if (!v) editing(n.id)
  }
  function snapTo(a: Grab, p: { x: number; y: number }, off = false) {
    const source = a.source
    const g: { x?: number; y?: number } = {}
    if (off) return { p, g }
    const excluded = (a.excluded ??= new Set(all(source.topic).map((t) => t.id)))
    let dx = 8 / Math.max(0.32, pos.z),
      dy = dx
    const q = { ...p }
    for (const b of graph.nodes) {
      if (excluded.has(b.topic.id)) continue
      if (Math.abs(p.x - b.x) < dx) {
        dx = Math.abs(p.x - b.x)
        q.x = g.x = b.x
      }
      if (Math.abs(p.y - b.y) < dy) {
        dy = Math.abs(p.y - b.y)
        q.y = g.y = b.y
      }
    }
    return { p: q, g }
  }
  function floatNode(id: string, p: { x: number; y: number }) {
    if (id === root.id) return
    mutate((n, d) => {
      const parent = all(d.root).find((t) => t.c.includes(n))!
      parent.c.splice(parent.c.indexOf(n), 1)
      n.float = p
      delete n.offset
      delete n.summary
      delete n.summaryRange
      d.root.c.push(n)
    }, id)
    select(id)
  }
  function updateRelation(i: number, style: Relation) {
    patch({ links: doc.links.map((p, j): Pair => (i === j ? [p[0], p[1], { ...p[2], ...style }] : p)) })
  }
  function removeRelation() {
    patch({ links: doc.links.filter((_, j) => j !== rel) })
    relation(-1)
  }
  function openRelation(i: number) {
    relation(i)
    select('')
    linking('')
    menu('')
    multiple([])
  }
  function beginLink() {
    relation(-1)
    multiple([])
    setHand(false)
    linking(link ? '' : sel || '@start')
    menu('')
  }
  async function openFile(f: File) {
    if (/\.(md|txt|markdown)$/i.test(f.name)) return openImport('markdown', f)
    if (/\.(xlsx|tsv|csv)$/i.test(f.name)) return openImport('table', f)
    if (/\.json$/i.test(f.name) && !/\.tmg\.json$/i.test(f.name) && f.size < 32 * 1024 * 1024) {
      try {
        const obj = JSON.parse(await f.text())
        if (!obj?.root?.id) return openImport('plugin', f)
      } catch {}
    }
    loading(true)
    try {
      const d = await importMap(f)
      load(d, true)
      requestAnimationFrame(() => {
        if (all(d.root).length > 65) {
          mov({ x: d.k === 0 ? 160 : wh.w / 2, y: wh.h / 2, z: 0.85 })
          say(shortcut('已按可读比例打开，按 Ctrl+0 查看全图'))
        }
      })
    } catch (e) {
      say('无法打开：' + (e instanceof Error && e.message ? e.message : '请检查文件格式或加密状态'))
    } finally {
      loading(false)
    }
  }
  function outputX(legacy = false) {
    try {
      download(exportMap(doc, legacy), legacy ? '-XMind8.xmind' : '.xmind')
    } catch {
      say('导出失败，请先保存可编辑副本')
    }
  }
  async function insertFile(f: File, attachment = false, id = sel, loc?: { x: number; y: number }) {
    if (f.size > 24 * 1024 * 1024 || !f.size) return say('请选择 24 MB 以内的非空文件')
    if (!attachment && !/^image\/(png|jpeg|gif|webp)$/.test(f.type))
      return say('支持 PNG、JPEG、GIF、WebP 图片')
    const bytes = pages.reduce(
      (sum, p) =>
        sum +
        all(p.root).reduce(
          (n, t) =>
            n +
            (!attachment && id === t.id ? 0 : t.pic?.length || 0) +
            (attachment && id === t.id ? 0 : t.attachment?.data.length || 0),
          0,
        ),
      0,
    )
    if (bytes * 0.75 + f.size > 60 * 1024 * 1024) return say('图片和附件合计超过 60 MB，请拆分文件')
    const data = encode(new Uint8Array(await f.arrayBuffer()))
    let attrs: Partial<Topic>
    if (attachment) attrs = { attachment: { name: f.name, data } }
    else {
      const pic = 'data:' + f.type + ';base64,' + data
      const ratio = await dimensions(pic)
      attrs = { pic, ratio, pw: Math.min(260, Math.max(44, Math.round(ratio * 155))) }
    }
    if (!id) free(loc, attrs)
    else {
      change(attrs, id)
      select(id)
    }
    R('样式')
    menu('')
  }
  function dataDialog(name: string, value = '') {
    write(value)
    dialog(name)
    menu('')
  }
  const boundary = useRef<{ parent: string; index: number; ids: string[] } | null>(null)
  function selectedRange() {
    const parent = nodes.find((t) => t.c.some((n) => n.id === sel))
    if (!parent) return
    const regular = parent.c.filter((n) => !n.float && !n.summary)
    const idx = regular.flatMap((n, i) => (selectedIds.has(n.id) ? [i] : []))
    if (idx.length !== multi.length + 1) return
    const a = idx[0],
      b = idx[idx.length - 1]
    return { parent, ids: regular.slice(a, b + 1).map((n) => n.id), range: '(' + a + ',' + b + ')' }
  }
  function editGroup(parent: string, index: number, ids: string[] = []) {
    const b = nodes.find((n) => n.id === parent)?.boundaries?.[index]
    boundary.current = { parent, index, ids: b?.ids || ids }
    dataDialog('分组外框', b?.title || '')
  }
  function applyGroup(remove = false) {
    const a = boundary.current!
    mutate((p) => {
      const next = [...(p.boundaries || [])]
      const val = { title: text.trim().slice(0, 120), ids: a.ids }
      if (a.index < 0) next.push(val)
      else if (remove) next.splice(a.index, 1)
      else next[a.index] = val
      p.boundaries = next
    }, a.parent)
    boundary.current = null
    dialog('')
    multiple([])
  }
  function frame() {
    if (!multi.length) {
      change({ frame: !target?.frame })
      return
    }
    const group = selectedRange()
    if (!group) return say(shortcut('请按住 Ctrl 选择同一父主题下的分支'))
    const index =
      group.parent.boundaries?.findIndex(
        (b) => b.ids.length === group.ids.length && b.ids.every((id) => group.ids.includes(id)),
      ) ?? -1
    editGroup(group.parent.id, index, group.ids)
  }
  function summarize() {
    if (!target) return
    const group = selectedRange()
    const regular = target.c.filter((n) => !n.float && !n.summary)
    const children = !multi.length && regular.length > 0
    if (!children && !group) return say('请选择同一父主题下的分支')
    const summary = {
      ...typedTopic('概要'),
      summary: '概要',
      summaryRange: children ? '(0,' + (regular.length - 1) + ')' : group!.range,
    }
    mutate(
      (n) => {
        n.fold = false
        n.c.push(summary)
      },
      children ? target.id : group!.parent.id,
    )
    multiple([])
    select(summary.id)
    editing(summary.id)
    requestAnimationFrame(fit)
  }
  function orderNode(step: number) {
    if (!target || target === root || target.float || target.summary) return
    mutate((n, d) => {
      const parent = all(d.root).find((p) => p.c.includes(n))!
      const regular = parent.c.filter((t) => !t.summary && !t.float)
      const other = regular[regular.indexOf(n) + step]
      if (!other) return
      const x = parent.c.indexOf(n),
        y = parent.c.indexOf(other)
      parent.c[x] = other
      parent.c[y] = n
    })
  }
  function plain(t: Topic, d = 0): string {
    return ['\t'.repeat(d) + t.t.replace(/\r?\n/g, ' '), ...t.c.map((c) => plain(c, d + 1))].join('\n')
  }
  function copyBranch(cut = false) {
    if (!target) return
    const selected = topLevel(root, new Set([target.id, ...multi]))
    if (cut && selected.includes(root)) return say('中心主题不能剪切')
    const ids = new Set(selected.flatMap(all).map((n) => n.id))
    const links = doc.links.filter(([a, b]) => (cut ? ids.has(a) || ids.has(b) : ids.has(a) && ids.has(b)))
    const content = selected.map((t) => plain(t)).join('\n')
    clipboard.current = {
      origin: root.id,
      branches: structuredClone(selected),
      links: structuredClone(links),
      cut,
      plain: content,
    }
    void navigator.clipboard?.writeText(content).catch(() => say('可在“更多”里粘贴分支'))
    if (cut) remove()
    say((cut ? '已剪切 ' : '已复制 ') + selected.length + ' 个分支')
    menu('')
  }
  function pasteOutline(s: string) {
    if (s.length > 1000000 || s.split('\n').length > 6500) return say('文字过多，请分批粘贴')
    const holder = topic(''),
      stack = [{ node: holder, level: -1 }]
    for (const ln of s.split(/\r?\n/)) {
      if (!ln.trim()) continue
      const level = ln.match(/^\s*/)?.[0].replace(/\t/g, '  ').length || 0
      while (stack.length > 1 && stack.at(-1)!.level >= level) stack.pop()
      if (stack.length > 96 || ln.length > 10000) return say('文字或层级超过限制')
      const node = typedTopic(ln.trim().replace(/^[-*+]\s+/, ''))
      stack.at(-1)!.node.c.push(node)
      stack.push({ node, level })
    }
    if (!holder.c.length) return
    mutate((n) => {
      n.fold = false
      n.c.push(...holder.c)
    }, sel || root.id)
    multiple([])
    select(holder.c[0].id)
    requestAnimationFrame(fit)
    say('已按缩进插入文字，可撤销')
  }
  function withinMediaLimit(items: Topic[]) {
    const bytes = items.reduce((sum, t) => sum + (t.pic?.length || 0) + (t.attachment?.data.length || 0), 0)
    if (bytes <= 80 * 1024 * 1024) return true
    say('图片和附件合计超过 60 MB，请拆分文件')
    return false
  }
  function pasteBranch() {
    const clip = clipboard.current
    if (!clip) return
    const existing = pages.flatMap((p) => all(p.root))
    const { branches, items, links } = duplicate(
      clip,
      root.id === clip.origin,
      new Set(existing.map((n) => n.id)),
    )
    if (existing.length + items.length > 6500) return say('粘贴后超过 6500 个节点，请分批处理')
    if (!withinMediaLimit([...existing, ...items])) return
    const ok = mutate(
      (n, d) => {
        n.fold = false
        n.c.push(...branches)
        d.links.push(...links)
      },
      sel || scoped?.id || root.id,
    )
    if (!ok) return
    clipboard.current = { ...clip, cut: false }
    select(branches[0].id)
    multiple(branches.slice(1).map((n) => n.id))
    say(
      '已粘贴 ' + branches.length + ' 个分支' + (links.length ? '，保留 ' + links.length + ' 条关联线' : ''),
    )
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (box28 || deck || (e.target instanceof Element && e.target.closest('.ai-side29'))) return
      if (
        request ||
        modal ||
        preview ||
        edit ||
        document.querySelector('dialog[open],.yz-pop') ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      const f = e.clipboardData?.files[0],
        s = e.clipboardData?.getData('text/plain') || ''
      if (f && /\.(xlsx|csv|md|tsv|markdown|xmind|json)$/i.test(f.name)) {
        e.preventDefault()
        void openFile(f)
        return
      }
      const table = s.split(/\r?\n/).some((row) => /\S[^\t]*\t/.test(row))
      if (clipboard.current && !f && (!s || s.replace(/\r/g, '') === clipboard.current.plain)) {
        e.preventDefault()
        pasteBranch()
      } else if (table) {
        e.preventDefault()
        openImport('table', s, f?.type.startsWith('image/') ? f : undefined)
      } else if (f?.type.startsWith('image/')) {
        e.preventDefault()
        void insertFile(f)
      } else if (s) {
        e.preventDefault()
        if (/(^|\n)\s*(#{1,6}\s|[-*+]\s|\d+\.\s|[>] )/.test(s)) openImport('markdown', s)
        else pasteOutline(s)
      }
    }
    const release = () => {
      dragSpace.current = false
      if (grab.current || drag.current || marquee.current) abortGesture()
    }
    window.addEventListener('paste', paste)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('blur', release)
    }
  })

  function say(msg: string) {
    T(msg)
    clearTimeout(tm.current)
    tm.current = window.setTimeout(() => T(''), 2300)
  }
  function commit(next: Doc, kind: 'edit' | 'load' | 'sheet' | 'restore' | 'import' = 'edit', refit = false) {
    const topics = sheetsOf(next).flatMap((p) => all(p.root))
    if (topics.length > 6500) {
      say('文件超过 6500 个节点')
      return
    }

    if (!withinMediaLimit(topics)) return
    if (next.root !== doc.root) {
      const depth = (t: Topic): number => 1 + Math.max(0, ...t.c.map(depth))
      if (depth(next.root) > 97) {
        say('已达到预览版的层级上限')
        return
      }
    }
    if (kind === 'load' && next.root.id !== doc.root.id) {
      const entries = [
        doc,
        ...recent.filter((t) => t.root.id !== doc.root.id && t.root.id !== next.root.id),
      ].slice(0, 6)
      recents(entries)
      void persist(storageKey + '-history', entries).catch(() => say('最近记录未保存，请导出副本'))
    }
    if (kind === 'load') snapshot('切换导图前')
    // 同一份导图的不同副本可能共用节点 ID，撤销或重做跨过文件边界时仍需隔离对话。
    const resetChat = kind !== 'edit'
    if (resetChat) setAiSession((v) => v + 1)
    undo.current.push({ doc, resetChat, refit })
    const cap = nodes.some((n) => n.pic || n.attachment) ? 15 : 80
    if (undo.current.length > cap) undo.current.splice(0, undo.current.length - cap)
    redo.current = []
    set(next)
    menu('')
    return true
  }
  function patch(attrs: Partial<Doc>) {
    commit({ ...doc, ...attrs })
  }
  function history(back = true) {
    const a = back ? undo : redo,
      b = back ? redo : undo,
      step = a.current.pop()
    if (!step) return
    b.current.push({ doc, resetChat: step.resetChat, refit: step.refit })
    if (step.refit) fitNext((v) => v + 1)
    if (step.resetChat) setAiSession((v) => v + 1)
    setScope('')
    set(step.doc)
    reset()
    select('')
    editing('')
    linking('')
    menu('')
  }
  function mutate(fn: (v: Topic, copy: Doc) => void, id = sel, kind: 'edit' | 'import' = 'edit') {
    const copy = { ...doc, root: cloneTree(doc.root), links: [...doc.links] }
    function cloneTree(n: Topic): Topic {
      return { ...n, c: n.c.map(cloneTree) }
    }
    const n = all(copy.root).find((t) => t.id === id)
    if (!n) return
    fn(n, copy)
    for (const node of all(copy.root)) {
      if (node.boundaries)
        node.boundaries = node.boundaries
          .map((b) => ({
            ...b,
            ids: b.ids.filter((id) => node.c.some((c) => c.id === id && !c.float && !c.summary)),
          }))
          .filter((b) => b.ids.length)
    }
    return commit(copy, kind)
  }
  function change(attrs: Partial<Topic>, id = sel) {
    mutate((t, d) => {
      if ('task' in attrs) {
        attrs = { ...attrs, progress: attrs.task == null ? undefined : attrs.task ? 100 : 0 }
        if (attrs.task == null) attrs = { ...attrs, priority: undefined, due: undefined, owner: undefined }
      }
      Object.assign(t, attrs)
      if (
        id === sel &&
        multi.length &&
        ![
          'offset',
          'pic',
          'attachment',
          'fold',
          't',
          'note',
          'url',
          'desc',
          'jump',
          'product',
          'metrics',
          'ad',
        ].some((k) => k in attrs)
      )
        for (const x of all(d.root)) if (x !== t && selectedIds.has(x.id)) Object.assign(x, attrs)
    }, id)
  }
  useEffect(() => {
    if (edit && !inputBox) {
      editing('')
      if (nodes.some((n) => n.id === edit)) focus(edit)
    }
  }, [edit, inputBox])
  function add(mode = 0) {
    if (pages.reduce((s, p) => s + all(p.root).length, 0) >= 6500) return say('预览版支持最多 6500 个节点')
    const fresh = typedTopic('新主题'),
      id = target?.id || scoped?.id || root.id
    if (scoped && id === scoped.id && mode !== 0) setScope('')
    const ok = mutate((n, d) => {
      const p = all(d.root).find((t) => t.c.includes(n))
      if (mode === 2) {
        fresh.c = [n]
        if (n.float) {
          fresh.float = n.float
          delete n.float
        }
        if (p) p.c[p.c.indexOf(n)] = fresh
        else d.root = fresh
      } else if (mode === 1 && p) {
        if (n.float) fresh.float = { x: n.float.x, y: n.float.y + 90 }
        p.c.splice(p.c.indexOf(n) + 1, 0, fresh)
      } else {
        n.fold = false
        n.c.push(fresh)
      }
    }, id)
    if (!ok) return
    multiple([])
    select(fresh.id)
    editing(fresh.id)
  }
  function remove() {
    if (!target || target === root) return
    snapshot('删除分支前')
    if (target === scoped || multi.includes(scope)) setScope('')
    linking('')
    const picked = new Set([...multi, sel].filter((id) => id !== root.id))
    mutate((n, d) => {
      const ids = new Set<string>()
      function prune(p: Topic) {
        p.c = p.c.filter((c) => {
          if (picked.has(c.id)) {
            all(c).forEach((t) => ids.add(t.id))
            return false
          }
          prune(c)
          return true
        })
      }
      const parent = all(d.root).find((t) => t.c.includes(n))!
      prune(d.root)
      d.links = d.links.filter(([a, b]) => !ids.has(a) && !ids.has(b))
      multiple([])
      select(ids.has(parent.id) ? root.id : parent.id)
    })
  }
  function choose(id: string, ctrl = false) {
    if (suppress.current || hand) return
    if (paint) {
      change(paint, id)
      brush(null)
      select(id)
      return
    }
    if (ctrl && !link && sel) {
      if (id === sel) {
        select(multi[0] || '')
        multiple(multi.slice(1))
      } else multiple(selectedIds.has(id) ? multi.filter((k) => k !== id) : [...multi, id])
      return
    }
    multiple([])
    relation(-1)
    if (!link && right && right !== '样式') R('样式')
    if (link === '@start') {
      linking(id)
      select(id)
      return
    }
    if (link && link !== id) {
      const idx = doc.links.findIndex((p) => p.includes(id) && p.includes(link))
      if (idx < 0) {
        patch({ links: [...doc.links, [link, id, {}]] })
        say('已建立关联线，单击线条编辑')
      } else openRelation(idx)
      linking('')
    }
    select(id)
    menu('')
  }
  function go(k: number) {
    setScope('')
    reset()
    patch({ k })
    select('')
    linking('')
    if (k === doc.k) fit()
  }
  function zoom(z: number, x = wh.w / 2, y = wh.h / 2) {
    z = Math.max(0.015, Math.min(5, z))
    mov({ x: x - ((x - pos.x) * z) / pos.z, y: y - ((y - pos.y) * z) / pos.z, z })
  }
  function toggle(name: string) {
    menu(pop === name ? '' : name)
  }
  function note(id = sel) {
    select(id)
    write(nodes.find((t) => t.id === id)?.note || '')
    dialog('备注')
    menu('')
  }
  function choosePanMode(active: boolean) {
    cancelGesture()
    linking('')
    brush(null)
    setHand(active)
    try {
      localStorage.setItem(panKey, active ? '1' : '0')
    } catch {
      say('本次已切换，无法记住鼠标偏好')
    }
  }
  function selectAllNodes() {
    // Include folded descendants, respecting the current branch focus.
    const items = scoped ? all(scoped) : nodes
    reset()
    select(items[0].id)
    multiple(items.slice(1).map((n) => n.id))
    if (right) R('样式')
    say('已选中 ' + items.length + ' 个节点' + (items.length > graph.nodes.length ? '（含折叠节点）' : ''))
  }
  function beginPan(e: React.PointerEvent<SVGSVGElement>, capture: boolean) {
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      left: pos.x,
      top: pos.y,
      pointer: e.pointerId,
      button: e.button,
      node: (e.target as Element).closest('[data-node]')?.getAttribute('data-node') || undefined,
    }
    if (capture) e.currentTarget.setPointerCapture(e.pointerId)
  }
  function moveCanvas(d: NonNullable<typeof drag.current>, clientX: number, clientY: number) {
    const x = d.left + clientX - d.x,
      y = d.top + clientY - d.y
    mov((v) => (x === v.x && y === v.y ? v : { ...v, x, y }))
  }
  function contextAt(x: number, y: number, topicId?: string) {
    reset()
    if (topicId) select(topicId)
    else anchor.current = model(x, y)
    at({
      topicId,
      x: Math.max(6, Math.min(innerWidth - 260, x)),
      y: Math.max(6, Math.min(innerHeight - (topicId ? 770 : 210), y)),
    })
    menu(topicId ? 'ctx' : 'blank')
  }
  function abortGesture() {
    const m = marquee.current
    if (m) {
      select(m.previous[0] || '')
      multiple(m.previous.slice(1))
      relation(m.relation)
    }
    const d = drag.current
    if (d) mov((v) => ({ ...v, x: d.left, y: d.top }))
    suppress.current = true
    cancelGesture()
  }
  function cancelGesture() {
    const key = grab.current?.pointer ?? drag.current?.pointer ?? marquee.current?.pointer
    grab.current = null
    drag.current = null
    marquee.current = null
    if (key != null && svg.current?.hasPointerCapture(key)) svg.current.releasePointerCapture(key)
    setRect(null)
    panning(false)
    ghostAt(null)
    drop('')
    setEdge(0)
    guide({})
  }

  function branchDrop(a: Grab, e: React.PointerEvent<SVGSVGElement>) {
    const x = e.clientX,
      y = e.clientY
    const p = model(x, y)
    const raw = dragPosition(a, p)
    const under = document.elementFromPoint(x, y)
    const outside = !under || !svg.current?.contains(under)
    // Hit-test the stationary layout, ignoring the entire moving branch.
    const hovered = under?.closest('[data-node]')?.getAttribute('data-node')
    const candidate = hovered && !a.family.has(hovered) ? byID.get(hovered) : undefined
    let target = outside ? undefined : candidate
    if (!outside && !target) {
      const pad = Math.min(7, 5 / pos.z)
      for (let i = graph.nodes.length - 1; i >= 0; i--) {
        const b = graph.nodes[i]
        if (
          Math.abs(p.x - b.x) <= b.w / 2 &&
          Math.abs(p.y - b.y) <= b.h / 2 + pad &&
          !a.family.has(b.topic.id)
        ) {
          target = b
          break
        }
      }
    }
    const side =
      !target || target.topic.id === shown.id || target.topic.float || target.topic.summary
        ? 0
        : p.y < target.y - target.h * 0.24
          ? -1
          : p.y > target.y + target.h * 0.24
            ? 1
            : 0
    const keep = !!a.source.canOffset && !e.shiftKey
    const position = snapTo(a, raw, keep || outside || e.altKey || !!target)
    const tip = outside
      ? '移回画布继续拖动'
      : target
        ? side < 0
          ? '插入同级上方'
          : side > 0
            ? '插入同级下方'
            : '移为子主题'
        : keep
          ? '移动分支 · 保留层级'
          : a.source.topic.float
            ? '移动自由主题'
            : '移为自由主题'
    return { ...position, tip, target, side, keep, outside }
  }

  function finishBranch(a: Grab, e: React.PointerEvent<SVGSVGElement>) {
    const { p, target, side, keep, outside } = branchDrop(a, e)
    if (outside) return
    if (target) return moveBranch(a.id, target.topic.id, side)
    const dx = p.x - a.source.x,
      dy = p.y - a.source.y
    if (Math.hypot(dx, dy) * pos.z < 1) return
    multiple([])
    if (keep) {
      const prev = a.source.topic.offset || { x: 0, y: 0 }
      const offset = { x: prev.x + dx, y: prev.y + dy }
      mutate((n) => {
        n.offset = Math.hypot(offset.x, offset.y) < 0.01 ? undefined : offset
      }, a.id)
      select(a.id)
    } else if (a.source.topic.float) {
      mutate((n) => {
        n.float = p
      }, a.id)
      select(a.id)
    } else {
      setScope('')
      floatNode(a.id, p)
    }
  }

  function moveBranch(from: string, to: string, edge: number) {
    if (!from || !to || from === to) return
    const source = nodes.find((n) => n.id === from)
    if (!source || all(source).some((n) => n.id === to)) return say('不能移入当前分支的下级')
    mutate((src, d) => {
      const items = all(d.root),
        p = items.find((n) => n.c.includes(src)),
        dest = items.find((n) => n.id === to)
      if (!p || !dest) return
      const next = edge ? items.find((n) => n.c.includes(dest)) : dest
      if (!next || (!edge && p === dest && !src.float)) return
      p.c.splice(p.c.indexOf(src), 1)
      delete src.float
      delete src.offset
      delete src.summary
      delete src.summaryRange
      if (edge) next.c.splice(next.c.indexOf(dest) + (edge > 0 ? 1 : 0), 0, src)
      else next.c.push(src)
      next.fold = false
    }, from)
    multiple([])
    select(from)
  }
  function boundsFrom(start: { x: number; y: number }, end: { x: number; y: number }) {
    return {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x),
      height: Math.abs(start.y - end.y),
    }
  }
  function marqueeMove(x: number, y: number) {
    const m = marquee.current
    if (!m) return false
    const box = boundsFrom(m, model(x, y))
    if (!suppress.current && Math.hypot(box.width, box.height) * pos.z <= 3) return false
    setRect(box)
    const ids = graph.nodes
      .filter(
        (n) =>
          n.x + n.w / 2 >= box.x &&
          n.y + n.h / 2 >= box.y &&
          n.x - n.w / 2 <= box.x + box.width &&
          n.y - n.h / 2 <= box.y + box.height,
      )
      .map((n) => n.topic.id)
    const chosen = m.add ? Array.from(new Set([...m.previous, ...ids])) : ids
    relation(-1)
    if (
      (chosen[0] || '') !== sel ||
      chosen.length !== multi.length + (sel ? 1 : 0) ||
      multi.some((id, i) => id !== chosen[i + 1])
    ) {
      select(chosen[0] || '')
      if (chosen.length > 1 || multi.length) multiple(chosen.slice(1))
    }
    suppress.current = true
    return chosen.length > 0
  }
  function changeLevel(level: number | 'all') {
    const copy = { ...doc, root: clone(root) }
    function clone(t: Topic): Topic {
      return { ...t, c: t.c.map(clone) }
    }
    setMapLevel(copy.root, level)
    const before = new Set(nodes.filter((n) => n.fold).map((n) => n.id))
    const affected = all(copy.root)
    if (affected.some((n) => before.has(n.id) !== !!n.fold) && !commit(copy, 'edit', true)) return
    setScope('')
    reset()
    fitNext((v) => v + 1)
    const count = affected.length
    say(
      (level === 'all'
        ? '已展开全部 ' + count + ' 个节点'
        : level === 0
          ? '已收起到中心主题'
          : '已展开至第 ' + level + ' 级') + ' · 当前画布',
    )
  }
  function newDoc(index: number) {
    const base = seed(index)
    const { font } = fontPrefs()
    return font && fontAvailable(font) ? applyFont(base, font, true) : base
  }
  function switchFont(font: string, every: boolean, style: boolean) {
    const refit = graph.nodes.length <= 65
    if (!commit(applyFont(doc, font, every, style), 'edit', refit)) return
    showFonts(false)
    if (refit) fitNext((v) => v + 1)
    say(
      (every ? '全部画布' : '当前画布') +
        '已应用' +
        (style ? '作者推荐样式' : fontLabel(font)) +
        shortcut(' · Ctrl+Z 可撤销'),
    )
  }
  function typedTopic(label: string): Topic {
    const n = topic(label)
    if (root.font) n.font = root.font
    return n
  }
  function load(d: Doc, external = false) {
    setScope('')
    setCommerceTab('')
    reset()
    if (!commit(d, 'load')) return
    select('')
    linking('')
    dialog('')
    menu('')
    const pref = fontPrefs()
    if (external && pref.imported && fontAvailable(pref.font)) {
      // The imported document is the prior undo step, preserving its original typography.
      const formatted = applyFont(d, pref.font, true)
      undo.current.push({ doc: d, resetChat: false, refit: all(d.root).length <= 65 })
      set(formatted)
      fitNext((v) => v + 1)
      say('已套用' + fontLabel(pref.font) + shortcut(' · Ctrl+Z 恢复导入时的字体'))
    } else {
      const missing = sheetsOf(d).some((p) => all(p.root).some((n) => n.font && !fontAvailable(n.font)))
      if (missing || (external && pref.imported))
        say('本机缺少对应字体，暂用系统字体显示 · 可在「字体」中载入')
      else say('已载入，可撤销返回上一张导图')
    }
  }
  function download(data: Blob, suffix: string) {
    if (macApp) {
      void saveMacFile(data, downloadName(root.t, suffix), say)
      menu('')
      return
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(data)
    a.download = (root.t.replace(/[\\/:*?"<>|]/g, '_').slice(0, 75) || '导图') + suffix
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    menu('')
  }
  function save() {
    const file = new Blob([JSON.stringify(doc)], { type: 'application/json' })
    download(file, '.tmg.json')
    if (file.size > 96 * 1024 * 1024) say('副本超过 96 MB，当前版本无法直接重开。请保留备份并拆分画布。')
  }
  function md(n: Topic, depth = 0): string {
    return (
      (depth === 0 ? '# ' : '  '.repeat(depth - 1) + '- ') +
      (n.task == null ? '' : n.task ? '[x] ' : '[ ] ') +
      (/^https?:\/\//i.test(n.url || '') ? '[' + n.t + '](' + n.url + ')' : n.t) +
      (n.note ? '\n' + '  '.repeat(depth) + '> ' + n.note.replace(/\n/g, ' ') : '') +
      '\n' +
      n.c.map((t) => md(t, depth + 1)).join('')
    )
  }
  async function image(format: 'png' | 'transparent' | 'jpeg' | 'webp' | 'svg') {
    const b = dims(),
      clone = svg.current!.cloneNode(true) as SVGSVGElement
    clone.querySelector('g[data-scene]')!.removeAttribute('transform')
    clone.querySelectorAll('.offscreen292').forEach((el) => el.removeAttribute('class'))
    clone.querySelectorAll('.fold,.halo,.guide').forEach((el) => el.remove())
    clone.setAttribute('viewBox', [b.l - 30, b.t - 30, b.w + 60, b.h + 60].join(' '))
    clone.setAttribute('width', String(Math.ceil(b.w + 60)))
    clone.setAttribute('height', String(Math.ceil(b.h + 60)))
    clone.setAttribute(
      'style',
      'background:' +
        (format === 'transparent' ? 'transparent' : palette[6]) +
        ';font-family:Arial, "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", sans-serif',
    )
    const used = new Set(graph.nodes.map((b) => b.topic.font || ''))
    if (localFonts().some((id) => used.has(id))) {
      if (format === 'svg') say('SVG 不附带本机字体文件。如需保持字形，请导出 PNG')
      else {
        try {
          await inlineRasterFonts(clone, used)
        } catch {
          say('无法载入图片所需字体，请重新添加本机字体')
          return
        }
      }
    }
    const data = new Blob([new XMLSerializer().serializeToString(clone)], {
      type: 'image/svg+xml;charset=utf-8',
    })
    if (format === 'svg') return download(data, '.svg')
    const i = new window.Image(),
      url = URL.createObjectURL(data)
    i.onload = () => {
      const c = document.createElement('canvas'),
        scale = Math.min(2, 7000 / Math.max(i.width, i.height),
          isMac ? Math.sqrt(16000000 / (i.width * i.height)) : Infinity)
      c.width = i.width * scale
      c.height = i.height * scale
      const cx = c.getContext('2d')
      if (!cx) {
        URL.revokeObjectURL(url)
        return say('无法创建图片画布，请用 SVG')
      }
      cx.fillStyle = palette[6]
      if (format !== 'transparent') cx.fillRect(0, 0, c.width, c.height)
      cx.drawImage(i, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      const type = format === 'transparent' ? 'png' : format
      c.toBlob(
        (v) => {
          if (!v) return say('图片太大，请用 SVG')
          if (type === 'webp' && v.type === 'image/png') {
            say('当前系统不支持导出 WebP，已改用 PNG')
            return download(v, '.png')
          }
          download(v, format === 'transparent' ? '-透明底.png' : type === 'jpeg' ? '.jpg' : '.' + type)
        },
        'image/' + type,
        0.94,
      )
    }
    i.onerror = () => {
      URL.revokeObjectURL(url)
      say('导出失败')
    }
    i.src = url
  }
  function openImport(mode: Mode, input?: string | File, image?: File) {
    menu('')
    setImport({ mode, input, image })
  }
  function acceptSuggestions(id: string, lines: string[], asTasks: boolean) {
    const dest = target || scoped || root
    if (id !== dest.id || left !== 'AI 对话' || wide || deck || !lines.length || lines.length > 12)
      return false
    if (dest.summary) {
      say('请先选中普通主题')
      return false
    }
    const labels = [...new Set(lines.map((s) => s.trim()).filter(Boolean))].filter(
      (s) => !dest.c.some((n) => n.t === s && (n.task != null) === asTasks),
    )
    if (!labels.length || labels.some((s) => s.length > 10000)) {
      say('内容过长、为空或已在当前分支中')
      return false
    }
    const ok = mutate((n) => {
      n.fold = false
      n.c.push(
        ...labels.map((t) => ({
          ...typedTopic(t),
          ...(asTasks ? { task: false, progress: 0 } : {}),
        })),
      )
    }, id)
    if (!ok) return false
    multiple([])
    select(id)
    say('已添加 ' + labels.length + (asTasks ? ' 项待办' : ' 个子主题') + shortcut('，Ctrl+Z 可撤销'))
    return true
  }
  function insert(items: Topic[], sheet = false, title = '导入内容') {
    if (!items.length) return say('没有可插入的内容')
    const list = items.flatMap(all)
    if (!withinMediaLimit([...pages.flatMap((p) => all(p.root)), ...list])) return
    const pref = fontPrefs()
    const family =
      pref.imported && fontAvailable(pref.font)
        ? pref.font
        : sheet
          ? fontAvailable(pref.font)
            ? pref.font
            : undefined
          : root.font
    if ((family && fontAvailable(family)) || (pref.imported && fontAvailable(pref.font)))
      items = items.map((n) => fontTree(n, family || ''))
    const supplied = items.length === 1
    if (pages.reduce((s, p) => s + all(p.root).length, 0) + list.length + (sheet && !supplied ? 1 : 0) > 6500)
      return say('导图总节点上限为 6500，请拆分导入')
    if (list.some((n) => n.t.length > 10000)) return say('单个主题请控制在 10000 字以内')
    const height = (n: Topic): number => 1 + Math.max(0, ...n.c.map(height))
    const location = target || scoped || root
    function findLevel(n: Topic, d = 0): number {
      if (n === location) return d
      for (const child of n.c) {
        const a = findLevel(child, d + 1)
        if (a >= 0) return a
      }
      return -1
    }
    if (Math.max(...items.map(height)) + (sheet ? (supplied ? 0 : 1) : findLevel(root) + 1) > 97)
      return say('层级过深，请拆分导入')
    if (sheet) {
      const pageRoot = supplied ? items[0] : { ...topic(title, items), font: family || undefined }
      switchSheet({
        root: pageRoot,
        k: 0,
        links: [],
        title: title.slice(0, 60),
        sid: uid(),
        index: pages.length,
      })
    } else {
      const ok = mutate(
        (n) => {
          n.fold = false
          n.c.push(...items)
        },
        location.id,
        'import',
      )
      if (!ok) return
      multiple([])
      select(items[0].id)
    }
    setImport(null)
    setHand(false)
    if (list.length > 65) {
      requestAnimationFrame(() => mov({ x: sheet || doc.k === 0 ? 150 : wh.w / 2, y: wh.h / 2, z: 0.85 }))
      say('已加入 ' + list.length + shortcut(' 个节点 · Ctrl+0 查看全图'))
    } else {
      requestAnimationFrame(fit)
      say('已加入 ' + list.length + ' 个节点，可撤销')
    }
  }
  function revise(n: Topic, value: string) {
    if (value !== n.t) {
      n.runs = remapRuns(n.runs, n.t, value)
      n.t = value
    }
  }
  function updateOne(id: string, p: Partial<Topic>) {
    mutate((n) => {
      if (p.t != null) revise(n, p.t)
      Object.assign(n, p)
    }, id)
  }
  function outlineCommand(id: string, t: string, action: OutlineAction) {
    let follow = id
    mutate((n, d) => {
      revise(n, t)
      if (action === 'save') return
      const list = all(d.root)
      const p = list.find((x) => x.c.includes(n))
      const regular = p?.c.filter((c) => !c.float && !c.summary) || []
      const i = regular.indexOf(n)
      if (action === 'inside' || action === 'next') {
        const child = typedTopic('新主题')
        if (action === 'inside' || !p) {
          n.fold = false
          n.c.push(child)
        } else {
          if (n.float) child.float = { x: n.float.x, y: n.float.y + 90 }
          p.c.splice(p.c.indexOf(n) + 1, 0, child)
        }
        follow = child.id
      } else if (p && i >= 0) {
        const index = p.c.indexOf(n)
        if (action === 'indent' && i > 0) {
          const prev = regular[i - 1]
          p.c.splice(index, 1)
          prev.c.push(n)
          prev.fold = false
        } else if (action === 'outdent') {
          const grand = list.find((x) => x.c.includes(p))
          if (grand && !p.float) {
            p.c.splice(index, 1)
            grand.c.splice(grand.c.indexOf(p) + 1, 0, n)
          }
        } else if (action === 'up' || action === 'down') {
          const other = regular[i + (action === 'up' ? -1 : 1)]
          if (other) {
            const otherIndex = p.c.indexOf(other)
            p.c[otherIndex] = n
            p.c[index] = other
          }
        }
      }
    }, id)
    multiple([])
    select(follow)
    if (action !== 'save') requestAnimationFrame(fit)
    return follow
  }
  function isolate(id: string) {
    const t = nodes.find((t) => t.id === id)
    if (!t || t === root) {
      setScope('')
      requestAnimationFrame(fit)
      return
    }
    if (t.fold) updateOne(t.id, { fold: false })
    reset()
    select(id)
    setScope(id)
    setHand(false)
  }
  function focus(id: string) {
    const exit = !!scoped && !all(scoped).some((n) => n.id === id)
    if (exit) setScope('')
    let b = byID.get(id)
    if (!b) {
      function reveal(t: Topic): Topic | undefined {
        if (t.id === id) return t
        for (let i = 0; i < t.c.length; i++) {
          const child = reveal(t.c[i])
          if (child) {
            if (child === t.c[i] && !t.fold) return t
            const c = [...t.c]
            c[i] = child
            return { ...t, c, fold: false }
          }
        }
      }
      const r = reveal(root)
      if (!r) return
      if (r !== root) patch({ root: r })
      const display = enrich(r)
      const sub = exit || !scoped ? display : all(display).find((t) => t.id === scope) || display
      b = layout(sub, doc.k, doc.dx, doc.dy, doc.align).nodes.find((n) => n.topic.id === id)
    }
    multiple([])
    relation(-1)
    select(id)
    setHand(false)
    linking('')
    if (b) mov({ x: wh.w / 2 - b.x, y: wh.h / 2 - b.y, z: 1 })
  }
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('.ai-side29,.letter29')) return
      if (grab.current?.moving || drag.current || marquee.current) {
        if (e.key === 'Escape') abortGesture()
        if (e.key !== 'Alt' && e.key !== 'Shift') e.preventDefault()
        return
      }
      if (deck) {
        if (e.key === 'Escape') exitDeck()
        if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) pageDeck(-1)
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) pageDeck(1)
        if (e.key !== 'Tab' && e.key !== 'Enter') e.preventDefault()
        return
      }
      if (box28 || e.isComposing || e.keyCode === 229 || edit) return
      if (e.defaultPrevented || document.querySelector('.yz-pop,dialog[open]')) return
      if (request) {
        if (e.key === 'Escape') setImport(null)
        return
      }
      if (e.key === 'Escape') {
        if (scoped && !preview && !modal && !edit && !pop && !link) {
          setScope('')
          requestAnimationFrame(fit)
          return
        }
        if (preview) {
          view('')
          return
        }
        reset()
        menu('')
        linking('')
        dialog('')
        editing('')
        W(false)
        return
      }
      if (
        modal ||
        preview ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      )
        return
      if (e.key === 'F8') {
        e.preventDefault()
        startDeck()
        return
      }
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase()
        if (k === 'a' && !e.altKey && !e.shiftKey) {
          e.preventDefault()
          if (!e.repeat) selectAllNodes()
          return
        }
        if (k === 'c' || k === 'x') {
          e.preventDefault()
          copyBranch(k === 'x')
          return
        }
        if (k === 's' && e.shiftKey) {
          e.preventDefault()
          outputX(doc.format === 'xml')
          return
        }
        if (!['s', 'z', 'y', 'f', 'o', '0'].includes(k)) return
        e.preventDefault()
        if (k === 's') save()
        if (k === 'o') file.current?.click()
        if (k === 'z' || k === 'y') history(k === 'z' && !e.shiftKey)
        if (k === '0') fit()
        if (k === 'f') {
          L('查找')
          requestAnimationFrame(() =>
            (document.getElementById('find291') as HTMLInputElement | null)?.select(),
          )
          Q('')
          W(false)
        }
        return
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        add(e.key === 'Enter' ? 1 : e.shiftKey ? 2 : 0)
      }
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault()
        orderNode(e.key === 'ArrowUp' ? -1 : 1)
        return
      }
      if (e.key.startsWith('Arrow') && !e.altKey && target && curr) {
        const sign = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1,
          hor = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
        let best: Box | undefined,
          distance = Infinity
        for (const b of graph.nodes) {
          const along = (hor ? b.x - curr.x : b.y - curr.y) * sign,
            across = Math.abs(hor ? b.y - curr.y : b.x - curr.x)
          if (along < 5) continue
          const score = along + across * 1.6
          if (score < distance) {
            distance = score
            best = b
          }
        }
        if (best) {
          e.preventDefault()
          select(best.topic.id)
          multiple([])
          const x = pos.x + best.x * pos.z,
            y = pos.y + best.y * pos.z
          if (x < 45 || x > wh.w - 45 || y < 80 || y > wh.h - 80)
            mov({ ...pos, x: wh.w / 2 - best.x * pos.z, y: wh.h / 2 - best.y * pos.z })
        }
        return
      }
      if (e.key === 'Delete' || (isMac && e.key === 'Backspace' && !e.altKey)) {
        e.preventDefault()
        if (isMac && e.repeat) return
        rel >= 0 ? removeRelation() : remove()
      }
      if (e.key === 'F2' && target) editing(sel)
      if (e.key === ' ') {
        e.preventDefault()
        dragSpace.current = true
      }
      if (e.key === 'Insert') free()
      if (e.key === 'F4' && target) change({ fold: !target.fold })
    }
    const release = (e: KeyboardEvent) => {
      if (e.key === ' ') dragSpace.current = false
    }
    window.addEventListener('keyup', release)
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('keyup', release)
    }
  })
  const inserts: Action[] = [
    [
      '插入图片',
      Image,
      () => {
        media.current?.click()
        menu('')
      },
      false,
      'Ctrl V',
    ],
    [
      '附件 / 音视频',
      Paperclip,
      () => {
        attach.current?.click()
        menu('')
      },
    ],
    [
      '设置节点跳转',
      ArrowUpRight,
      () => {
        menu('')
        setBox28({ kind: 'jump' })
      },
      !target,
    ],
    ['标签', Tags, () => dataDialog('标签', target?.tag), !target],
    ['描述', AlignLeft, () => dataDialog('描述', target?.desc), !target],
    ['超链接', Link2, () => dataDialog('超链接', target?.url), !target],
    [
      '图标和形状',
      Palette,
      () => {
        R('样式')
        W(false)
        menu('')
      },
      !target,
    ],
    ['概要', Combine, summarize, !target],
    ['分支编号', ListChecks, () => change({ number: !target?.number }), !target?.c.length],
  ]
  const extras: Action[] = [
    ...(target?.offset ? [['恢复自动位置', Move, () => change({ offset: undefined })] as Action] : []),
    ...(nodes.some((n) => n.offset)
      ? [
          [
            '重排当前画布',
            Network,
            () =>
              mutate(
                (r) =>
                  all(r).forEach((t) => {
                    delete t.offset
                  }),
                root.id,
              ),
          ] as Action,
        ]
      : []),
    ['演示模式', Presentation, startDeck, false, 'F8'],
    ['历史版本', History, openVersions],
    ...(target?.jump ? [['跳转到目标节点', ArrowUpRight, () => openLinked(target.jump!)] as Action] : []),
    ['聚焦此分支', Focus, () => isolate(sel), !target || target === root],
    [
      '任务清单',
      ListTodo,
      () => {
        menu('')
        L('任务')
        W(false)
      },
    ],
    ['复制分支', Copy, () => copyBranch(), !target, 'Ctrl C'],
    ['剪切分支', Scissors, () => copyBranch(true), !target || target === root, 'Ctrl X'],
    ['粘贴分支', Clipboard, pasteBranch, !clipboard.current, 'Ctrl V'],
    [
      '格式刷',
      Stamp,
      () => {
        if (!target) return
        const {
          fill,
          ink,
          bold,
          shape,
          font,
          italic,
          underline,
          strike,
          alpha,
          size,
          border,
          borderW,
          dashed,
          branch,
          branchDash,
          branchW,
        } = target
        brush({
          fill,
          ink,
          bold,
          shape,
          font,
          italic,
          underline,
          strike,
          alpha,
          size,
          border,
          borderW,
          dashed,
          branch,
          branchDash,
          branchW,
        })
        menu('')
      },
      !target,
    ],
    [
      '查找替换',
      Search,
      () => {
        L('查找')
        W(false)
        menu('')
        Q('')
      },
      false,
      'Ctrl F',
    ],
    [
      '编辑文字',
      PenLine,
      () => {
        editing(sel)
        menu('')
      },
      !target,
      'F2',
    ],
    ['插入上级主题', ArrowUp, () => add(2), !target, 'Shift Tab'],
    [
      target?.task == null ? '设为任务' : '取消任务',
      ListChecks,
      () => change({ task: target?.task == null ? false : undefined }),
      !target,
    ],
    [
      target?.fold ? '展开分支' : '折叠分支',
      GitFork,
      () => change({ fold: !target?.fold }),
      !target?.c.length,
      'F4',
    ],
    ['删除分支', Trash2, remove, !target || target === root, 'Del'],
  ]
  const tools: Action[] = [
    ['子主题', SquarePlus, () => add(), false, 'Tab'],
    ['同级主题', GitBranch, () => add(1), !target || target === root, 'Enter'],
    ['自由主题', Move, () => free(), false, isMac ? '双击空白' : 'Insert'],
    ['关联线', Waypoints, beginLink],
    ['插入', PlusSquare, () => toggle('insert')],
    ['外框', SquareDashed, frame, !target],
    ['备注', StickyNote, () => note(), !target],
    ['展开', ChevronsUpDown, () => changeLevel('all')],
    ['收起', ChevronsDownUp, () => changeLevel(0)],
    ['层级', ListTree, () => toggle('level292')],
    [
      '字体',
      Type,
      () => {
        menu('')
        showFonts(true)
      },
    ],
    ['更多', MoreHorizontal, () => toggle('more')],
  ]
  const fileActions: Action[] = [
    ['新建空白导图', FilePlus2, () => load(newDoc(-1))],
    [
      '打开 XMind / 本地导图',
      FolderOpen,
      () => {
        menu('')
        file.current?.click()
      },
      false,
      'Ctrl O',
    ],
    ['保存副本', Save, save, false, 'Ctrl S'],
    ['历史版本', History, openVersions],
    ['表格导入', Sheet, () => openImport('table')],
    ['Markdown / AI 大纲', FileText, () => openImport('markdown')],
    ['插件数据导入', FileDown, () => openImport('plugin')],
    ['另存 XMind', FileUp, () => outputX(doc.format === 'xml'), false, 'Ctrl Shift S'],
    [
      '新建画布',
      Layers3,
      () => {
        const p = newDoc(-1)
        switchSheet({
          root: p.root,
          links: [],
          k: p.k,
          title: '画布 ' + (pages.length + 1),
          index: pages.length,
          sid: uid(),
        })
      },
    ],
    ['重命名画布', PenLine, () => dataDialog('画布名称', doc.title || root.t)],
    [
      '快捷键',
      Keyboard,
      () => {
        dialog('快捷键')
        menu('')
      },
    ],
  ]
  const tabs = ['样式', '骨架', '配色', '画布']
  const side: [string, LucideIcon][] = [
    ['结构', Workflow],
    ['模板', LayoutGrid],
    ['大纲', ListTree],
    ['任务', ListTodo],
    ['查找', Search],
    ['电商工具', Store],
    ['AI 对话', MessageSquareText],
  ]
  const list = pick === '常用' && !query ? [['常用结构', ...common.map((i) => layouts[i])]] : categories

  const slider = (name: string, key: 'dx' | 'dy', min: number, max: number) => (
    <label>
      {name}
      <b>{doc[key]}</b>
      <input
        type="range"
        min={min}
        max={max}
        value={doc[key]}
        onChange={(e) => patch({ [key]: +e.target.value })}
      />
    </label>
  )
  const options = (name: string, opts: string[], value: number, fn: (i: number) => void) => (
    <div className="option">
      {name}
      <div className="seg">
        {opts.map((s, i) => (
          <button className={i === value ? 'on' : ''} key={s} onClick={() => fn(i)}>
            {s}
          </button>
        ))}
      </div>
    </div>
  )
  const toggleRow = (name: string, v: boolean, fn: () => void) => (
    <button className="toggle" onClick={fn}>
      {name}
      <span className={v ? 'yes' : ''} />
    </button>
  )
  const handlers: NodeActions = {
    click: choose,
    edit: (id) => {
      if (!hand && !link) editing(id)
    },
    change,
    note,
    preview: view,
    link: (t) => {
      select(t.id)
      multiple([])
      dataDialog('超链接', t.url)
    },
  }
  const actions = useRef(handlers)
  React.useLayoutEffect(() => {
    actions.current = handlers
  })
  // Keep topic DOM and handlers mounted during a drag. In a zoomed large map
  // skip painting only blocks completely outside the padded viewport. Use the
  // live preview boxes so a moving branch can cross a block boundary.
  const blocks = useMemo(() => {
    const size = scene.nodes.length < 512 ? scene.nodes.length || 1 : 48
    const groups = []
    for (let i = 0; i < scene.nodes.length; i += size) {
      const boxes = scene.nodes.slice(i, i + size)
      const content = boxes.map((n) => {
        const id = n.topic.id
        return (
          <TopicView
            key={id}
            doc={doc}
            n={n}
            actions={actions}
            scale={pos.z}
            active={moving ? dropping === id || moving.id === id : selectedIds.has(id)}
            moving={!!moving?.family.has(id)}
          />
        )
      })
      groups.push({ box: bounds(boxes), content: <>{content}</> })
    }
    return groups
  }, [scene.nodes, doc, pos.z, moving, dropping, selectedIds])
  const topics =
    blocks.length === 1
      ? blocks[0].content
      : blocks.map(({ box, content }, i) => {
          const pad = 160 + 80 * pos.z
          const skip =
            pos.x + box.r * pos.z < -pad ||
            pos.y + box.b * pos.z < -pad ||
            pos.x + box.l * pos.z > wh.w + pad ||
            pos.y + box.t * pos.z > wh.h + pad
          return (
            <g key={i} className={skip ? 'offscreen292' : undefined}>
              {content}
            </g>
          )
        })
  const edges = useMemo(
    () => (
      <>
        {scene.edges.map(({ a, b, kind }) => (
          <BranchLine key={b.topic.id} a={a} b={b} kind={kind} doc={doc} />
        ))}
      </>
    ),
    [scene.edges, doc],
  )
  const miniature = useMemo(
    () =>
      mini && (
        <>
          {graph.edges.map(({ a, b }) => (
            <line key={b.topic.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#a4bae0" strokeWidth={5} />
          ))}
          {graph.nodes.map((n) => (
            <rect
              key={n.topic.id}
              x={n.x - n.w / 2}
              y={n.y - n.h / 2}
              width={n.w}
              height={n.h}
              rx={6}
              fill={n.d ? '#8ca9cf' : '#2878f8'}
            />
          ))}
        </>
      ),
    [mini, graph],
  )
  return (
    <main
      className={deck ? 'wide present28' : wide ? 'wide' : ''}
      onPointerDown={(e) => {
        if (!(e.target as Element).closest('.float,.opener')) menu('')
      }}
    >
      {fontsOpen && (
        <FontPanel292
          doc={doc}
          close={() => showFonts(false)}
          changed={() => refreshFonts((v) => v + 1)}
          apply={switchFont}
        />
      )}
      <header>
        <section className="file opener">
          <button className="logo" title="文件" onClick={() => toggle('file')}>
            <img
              alt=""
              width="38"
              height="38"
              src={document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href}
            />
          </button>
          <button className="name" onClick={() => toggle('file')}>
            <strong>
              {root.t}
              <ChevronDown size={14} />
            </strong>
            <small>
              <CheckCircle2 size={12} />
              {saved ? '已保存到本机' : '请导出备份'}
            </small>
          </button>
          {pop === 'file' && (
            <div className="float">
              <Actions items={fileActions.slice(0, 4)} />
              <div className="menu-group29" />
              <Actions items={fileActions.slice(4, 8)} />
              <div className="menu-group29" />
              <Actions items={fileActions.slice(8)} />
              {recent.length > 0 && (
                <>
                  <hr />
                  <h4>最近切换</h4>
                  {recent.map((d) => (
                    <button key={d.root.id} title={d.root.t} onClick={() => load(d)}>
                      <FileText size={15} />
                      <span className="menu-label29">{d.root.t}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
          <input
            hidden
            type="file"
            accept=".json,.xmind,.xlsx,.tsv,.csv,.txt,.md,.markdown"
            ref={file}
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (f) await openFile(f)
            }}
          />
        </section>
        <input
          ref={media}
          hidden
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void insertFile(f, false, mediaFor.current || sel)
            mediaFor.current = ''
            e.target.value = ''
          }}
        />
        <input
          ref={attach}
          hidden
          type="file"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void insertFile(f, true)
            e.target.value = ''
          }}
        />
        <div className="history">
          <button title="打开 XMind / 本地导图" onClick={() => file.current?.click()}>
            <FolderOpen />
          </button>
          <button title={shortcut('撤销 Ctrl Z')} disabled={!undo.current.length} onClick={() => history()}>
            <Undo2 />
          </button>
          <button title={shortcut('重做 Ctrl Y')} disabled={!redo.current.length} onClick={() => history(false)}>
            <Redo2 />
          </button>
        </div>
        <section className="tools">
          {tools.map(([name, I, fn, disabled, key]) => (
            <button
              key={name}
              title={
                disabled
                  ? '请先选择合适的节点'
                  : name === '展开'
                    ? '展开全部节点'
                    : name === '收起'
                      ? '全部收起，只看中心主题'
                      : name === '层级'
                        ? '按层级展开'
                        : name === '字体'
                          ? '统一全图字体 · 作者推荐样式'
                          : name + ' ' + (key || '')
              }
              aria-expanded={name === '层级' ? pop === 'level292' : undefined}
              data-tool={name}
              disabled={disabled}
              className={
                (['更多', '插入', '层级'].includes(name) ? 'opener ' : '') +
                (pop === 'level292' && name === '层级' ? 'chosen ' : '') +
                ((name === '关联线' && link) || (name === '外框' && target?.frame) ? 'chosen' : '')
              }
              onClick={fn}
            >
              <I size={20} />
              {name}
            </button>
          ))}
          {pop === 'level292' && (
            <div className="float end levels292">
              <div>当前画布 · {nodes.length} 个节点</div>
              <button onClick={() => changeLevel(0)}>只看中心主题</button>
              {['一级', '二级', '三级'].map((level, i) => (
                <button key={level} onClick={() => changeLevel(i + 1)}>
                  展开至{level}
                </button>
              ))}
              <button onClick={() => changeLevel('all')}>展开所有层级</button>
            </div>
          )}
          {pop === 'insert' && (
            <div className="float end insert">
              <Actions items={inserts} />
            </div>
          )}
          {pop === 'more' && (
            <div className="float end">
              <Actions items={extras} />
            </div>
          )}
        </section>
        <section className="exports">
          <button title={shortcut('保存副本 Ctrl S')} onClick={save}>
            <Save size={19} />
          </button>
          <button title="切换右侧面板" className="settings" onClick={() => R(right ? '' : '配色')}>
            <PanelRight size={19} />
          </button>
          <button className="blue opener" onClick={() => toggle('export')}>
            <Download size={16} />
            导出
            <ChevronDown size={13} />
          </button>
          {pop === 'export' && (
            <div className="float end">
              <Actions
                items={[
                  ['XMind 导图', FileUp, () => outputX(false)],
                  ['XMind 8 兼容版', FileUp, () => outputX(true)],
                  ['可编辑导图', FileJson, save],
                  [
                    'Excel 表格',
                    Sheet,
                    () => {
                      try {
                        download(exportExcel(doc), '.xlsx')
                      } catch (e) {
                        say(e instanceof Error ? e.message : '导出失败，请检查内容')
                      }
                    },
                  ],
                  ['PNG 图片', Image, () => image('png')],
                  ['透明底 PNG', Image, () => image('transparent')],
                  ['JPG 图片', Image, () => image('jpeg')],
                  ['WebP 图片', Image, () => image('webp')],
                  ['SVG 矢量图', PenLine, () => image('svg')],
                  ['纯文本大纲', FileText, () => download(new Blob(['\ufeff', plain(root)]), '.txt')],
                  ['Markdown 大纲', FileText, () => download(new Blob([md(root)]), '.md')],
                ]}
              />
            </div>
          )}
        </section>
      </header>
      <div className="workspace">
        {!wide && (
          <>
            <nav>
              {side.map(([name, I]) => (
                <button
                  key={name}
                  className={(left === name ? 'chosen ' : '') + (name === '电商工具' ? 'nav-shop' : '')}
                  aria-pressed={left === name}
                  onClick={() => {
                    L(left === name ? '' : name)
                    Q('')
                  }}
                >
                  <I size={21} />
                  {name}
                </button>
              ))}
              <AuthorLetter />
              <button className="help" title="快捷键" onClick={() => dialog('快捷键')}>
                <Keyboard size={20} />
                快捷键
              </button>
            </nav>
            {left && left !== 'AI 对话' && (
              <aside
                ref={panel}
                className={
                  'left ' +
                  (left === '电商工具' ? 'store25' : left === '任务' || left === '大纲' ? 'extra25' : '')
                }
              >
                <div className="heading">
                  {left === '结构'
                    ? '导图结构'
                    : left === '模板'
                      ? '电商模板'
                      : left === '查找'
                        ? '查找节点'
                        : left === '大纲'
                          ? '文档大纲'
                          : left === '任务'
                            ? '运营任务'
                            : left}
                  {left === '结构' && <em>39</em>}
                  <button title="收起" onClick={() => L('')}>
                    <ChevronLeft size={17} />
                  </button>
                </div>
                {left === '结构' && (
                  <>
                    <div className="seg">
                      {['常用', '全部'].map((s) => (
                        <button
                          key={s}
                          className={pick === s ? 'on' : ''}
                          onClick={() => {
                            P(s)
                            Q('')
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    {pick === '全部' && (
                      <div className="find">
                        <Search size={15} />
                        <input placeholder="搜索结构" value={query} onChange={(e) => Q(e.target.value)} />
                      </div>
                    )}
                    <div className="scroll" key={pick}>
                      {list.map(([name, ...items]) => {
                        const rows = items.filter((s) => s.toLowerCase().includes(query.toLowerCase()))
                        return rows.length ? (
                          <section key={name}>
                            {pick !== '常用' && <h4>{name}</h4>}
                            <div className="grid">
                              {rows.map((s) => {
                                const k = layouts.indexOf(s)
                                return (
                                  <button
                                    key={s}
                                    data-k={k}
                                    className={doc.k === k ? 'active' : ''}
                                    onClick={() => go(k)}
                                  >
                                    <div className="mini">
                                      <Mini k={k} />
                                    </div>
                                    {s.replace('树形图-水平', '水平').replace('时间线-', '时间线·')}
                                  </button>
                                )
                              })}
                            </div>
                          </section>
                        ) : null
                      })}
                      {!layouts.some((s) => s.toLowerCase().includes(query.toLowerCase())) && (
                        <p>没有匹配的结构</p>
                      )}
                    </div>
                  </>
                )}
                {left === '模板' && (
                  <div className="scroll templates">
                    <button className="new" onClick={() => load(newDoc(-1))}>
                      <Plus size={16} />
                      新建空白导图
                    </button>
                    {templates.map(([name], i) => (
                      <button key={name} onClick={() => load(newDoc(i))}>
                        <div className="mini">
                          <Mini k={seed(i).k} theme={0} />
                        </div>
                        {name}
                      </button>
                    ))}
                  </div>
                )}
                {left === '电商工具' && (
                  <div className="commerce-host">
                    <Commerce
                      root={root}
                      target={target}
                      update={updateOne}
                      focus={focus}
                      openImport={openImport}
                      media={(id) => {
                        mediaFor.current = id
                        media.current?.click()
                      }}
                      say={say}
                      insert={(items) => insert(items)}
                      tab={commerceTab}
                      onTab={setCommerceTab}
                    />
                  </div>
                )}
                {left === '大纲' && (
                  <Outline
                    root={root}
                    target={target}
                    focus={focus}
                    update={updateOne}
                    zoom={isolate}
                    perform={outlineCommand}
                  />
                )}
                {left === '任务' && <Tasks root={root} target={target} focus={focus} update={updateOne} />}
                {left === '查找' && (
                  <FindPanel
                    pages={pages}
                    root={doc.root}
                    selected={sel}
                    jump={openLinked}
                    replaceTitles={(changes) => {
                      const applied = mutate((r) => {
                        for (const t of all(r)) {
                          const change = changes.get(t.id)
                          if (change) Object.assign(t, change)
                        }
                      }, root.id)
                      if (applied) say('已替换 ' + changes.size + ' 个标题，可撤销')
                    }}
                  />
                )}
              </aside>
            )}
          </>
        )}
        <aside
          className={left === 'AI 对话' && !wide ? 'left ai-side29' : 'ai-side29'}
          hidden={wide || left !== 'AI 对话'}
        >
          <AIChat
            topic={target || scoped || root}
            sheetId={root.id}
            sheet={doc}
            pages={pages}
            sessionId={aiSession}
            topicRequest={aiTopicRequest}
            visible={!wide && left === 'AI 对话'}
            onInsert={acceptSuggestions}
            onClose={() => L('')}
          />
        </aside>
        <div
          className={'canvas' + (pan ? ' pan' : '') + (hand ? ' hand' : '') + (link ? ' connecting' : '')}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (deck || box28) return
            const f = e.dataTransfer.files[0]
            if (!f) return
            if (/\.(json|xmind|md|markdown|txt|csv|tsv|xlsx)$/i.test(f.name)) {
              void openFile(f)
              return
            }
            const target = (e.target as Element).closest('[data-node]')?.getAttribute('data-node')
            void insertFile(f, !f.type.startsWith('image/'), target || '', model(e.clientX, e.clientY))
          }}
          ref={canvas}
          style={{
            backgroundColor: palette[6],
            backgroundImage: doc.dots
              ? 'radial-gradient(' + (doc.theme === 7 ? '#31405a' : '#e7ecf5') + ' .85px, transparent 1px)'
              : 'none',
            backgroundPosition: pos.x + 'px ' + pos.y + 'px',
          }}
          onWheel={(e) => {
            if (
              isMac ||
              grab.current ||
              drag.current ||
              marquee.current ||
              (e.target as Element).closest('.pages,.float,.sheet29')
            )
              return
            const b = e.currentTarget.getBoundingClientRect()
            if (e.shiftKey) {
              mov({ ...pos, x: pos.x - e.deltaY })
              return
            }
            zoom(pos.z * Math.exp(-0.0013 * e.deltaY), e.clientX - b.x, e.clientY - b.y)
          }}
        >
          <svg
            ref={svg}
            className={'drawing' + (ghost ? ' dragging29' : '')}
            width="100%"
            height="100%"
            onPointerDownCapture={(e) => {
              if (!e.isPrimary) return
              suppress.current = false
              // Pan before node controls (including resize handles and relation bends)
              // can take pointer capture. Right clicks are resolved on release.
              if (e.button === 0 && !dragSpace.current && (!hand || e.shiftKey)) return
              if (![0, 1, 2].includes(e.button)) return
              e.stopPropagation()
              menu('')
              beginPan(e, true)
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return
              const el = e.target as Element,
                node = el.closest('[data-node]')?.getAttribute('data-node')
              if (el.closest('.fold,[data-resize]') || (link && node) || ((e.ctrlKey || e.metaKey) && node))
                return
              if (!node && !link && !deck && (e.pointerType !== 'touch' || e.shiftKey)) {
                marquee.current = {
                  ...model(e.clientX, e.clientY),
                  pointer: e.pointerId,
                  add: e.ctrlKey || e.metaKey,
                  previous: sel ? [sel, ...multi] : [],
                  relation: rel,
                }
                e.currentTarget.setPointerCapture(e.pointerId)
                return
              }
              if (node && node !== shown.id && !hand) {
                const source = byID.get(node)
                if (!source || deck) return
                grab.current = {
                  id: node,
                  x: e.clientX,
                  y: e.clientY,
                  pointer: e.pointerId,
                  start: model(e.clientX, e.clientY),
                  source,
                  family: branchIds(source.topic),
                  moving: false,
                }
                return
              }
              if (!node && !link) {
                select('')
                multiple([])
                relation(-1)
              }
              if (!node && link) {
                linking('')
                return
              }
              beginPan(e, !node)
            }}
            onPointerMove={(e) => {
              if (!e.isPrimary) return
              if (marquee.current) {
                if (marquee.current.pointer === e.pointerId) marqueeMove(e.clientX, e.clientY)
                return
              }
              const a = grab.current
              if (link) point(model(e.clientX, e.clientY))
              if (
                a &&
                a.pointer === e.pointerId &&
                e.buttons === 1 &&
                (a.moving || Math.hypot(a.x - e.clientX, a.y - e.clientY) > 4)
              ) {
                if (!a.moving) {
                  a.moving = true
                  suppress.current = true
                  e.currentTarget.setPointerCapture(e.pointerId)
                  relation(-1)
                }
                const { p, g, target, side, tip, outside } = branchDrop(a, e)
                drop(target?.topic.id || '')
                setEdge(side)
                guide(g)
                ghostAt({ ...p, tip, blocked: outside })
                return
              }
              const d = drag.current
              if (
                d &&
                d.pointer === e.pointerId &&
                e.buttons &&
                (suppress.current || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3)
              ) {
                if (!suppress.current) {
                  suppress.current = true
                  if (!e.currentTarget.hasPointerCapture(e.pointerId))
                    e.currentTarget.setPointerCapture(e.pointerId)
                  panning(true)
                }
                moveCanvas(d, e.clientX, e.clientY)
              }
            }}
            onPointerUp={(e) => {
              if (!e.isPrimary) return
              if (marquee.current) {
                if (marquee.current.pointer !== e.pointerId) return
                if (marqueeMove(e.clientX, e.clientY)) {
                  if (right) R('样式')
                } else if (!suppress.current && !marquee.current.add) {
                  select('')
                  multiple([])
                  relation(-1)
                }
                marquee.current = null
                setRect(null)
                return
              }
              const d = drag.current
              if (d && d.pointer !== e.pointerId) return
              // A quick release may be beyond the final coalesced pointermove.
              if (d && (suppress.current || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3)) {
                suppress.current = true
                moveCanvas(d, e.clientX, e.clientY)
              } else if (d?.button === 2) {
                contextAt(e.clientX, e.clientY, d.node)
                return
              }
              const a = grab.current
              if (a && a.pointer !== e.pointerId) return
              if (a?.moving) finishBranch(a, e)
              cancelGesture()
            }}
            onPointerCancel={abortGesture}
            onPointerLeave={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) cancelGesture()
            }}
            onLostPointerCapture={(e) => {
              if (e.target === e.currentTarget && (grab.current || drag.current || marquee.current))
                abortGesture()
            }}
            onDoubleClick={(e) => {
              if (
                !hand &&
                !dragSpace.current &&
                !suppress.current &&
                !(e.target as Element).closest('[data-node],[data-rel]')
              )
                free(model(e.clientX, e.clientY))
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              if (e.button === 2 || suppress.current) return
              const id = (e.target as Element).closest('[data-node]')?.getAttribute('data-node')
              contextAt(e.clientX, e.clientY, id || undefined)
            }}
          >
            <g
              data-scene=""
              transform={'translate(' + pos.x + ' ' + pos.y + ') scale(' + pos.z + ')'}
              ref={drawing}
            >
              <Boundaries nodes={scene.nodes} byID={scene.byID} color={palette[1]} open={editGroup} />
              {scene.marks.map((m, i) => {
                const c = doc.rainbow && m.branch >= 0 ? themes[m.branch % 6][1] : palette[1]
                return (
                  <path
                    key={i}
                    d={m.p}
                    transform={m.x || m.y ? 'translate(' + (m.x || 0) + ' ' + (m.y || 0) + ')' : undefined}
                    stroke={c}
                    strokeWidth={2}
                    fill={m.fill ? c : 'none'}
                    opacity={m.alpha}
                  />
                )
              })}
              {edges}
              {doc.links.map(([i, j, r], idx) => {
                const a = scene.byID.get(i),
                  b = scene.byID.get(j)
                return (
                  a &&
                  b && (
                    <Connector
                      key={i + j}
                      a={a}
                      b={b}
                      index={idx}
                      r={r || {}}
                      active={rel === idx}
                      onSelect={() => openRelation(idx)}
                      modify={(style) => updateRelation(idx, style)}
                      scale={pos.z}
                    />
                  )
                )
              })}
              {link && pointer && byID.has(link) && (
                <line
                  className="guide"
                  x1={byID.get(link)!.x}
                  y1={byID.get(link)!.y}
                  x2={pointer.x}
                  y2={pointer.y}
                  stroke="#2878f8"
                  strokeDasharray="6 4"
                  strokeWidth={2 / pos.z}
                  pointerEvents="none"
                />
              )}
              {topics}
              {ghost && alignGuide.x != null && (
                <line
                  className="guide snapline28"
                  vectorEffect="non-scaling-stroke"
                  x1={alignGuide.x}
                  x2={alignGuide.x}
                  y1={-pos.y / pos.z}
                  y2={(wh.h - pos.y) / pos.z}
                />
              )}
              {ghost && alignGuide.y != null && (
                <line
                  className="guide snapline28"
                  vectorEffect="non-scaling-stroke"
                  y1={alignGuide.y}
                  y2={alignGuide.y}
                  x1={-pos.x / pos.z}
                  x2={(wh.w - pos.x) / pos.z}
                />
              )}
              {rect && <rect {...rect} className="guide box25" vectorEffect="non-scaling-stroke" />}
              {dropBox && edge !== 0 && (
                <line
                  className="guide insert25"
                  vectorEffect="non-scaling-stroke"
                  x1={dropBox.x - dropBox.w / 2 - 5}
                  x2={dropBox.x + dropBox.w / 2 + 5}
                  y1={dropBox.y + edge * (dropBox.h / 2 + 4)}
                  y2={dropBox.y + edge * (dropBox.h / 2 + 4)}
                />
              )}
            </g>
          </svg>
          {ghost && (
            <div
              className={'ghost' + (ghost.blocked ? ' cancelled' : '')}
              style={{
                left: Math.max(6, Math.min(wh.w - 170, pos.x + pos.z * ghost.x - 65)),
                top: Math.max(
                  8,
                  Math.min(
                    wh.h - 42,
                    pos.y + (pos.z * (grab.current?.source.h || 0)) / 2 + pos.z * ghost.y + 12,
                  ),
                ),
              }}
            >
              {ghost.tip}
            </div>
          )}
          {deck && (
            <div className="deck28">
              <div className="deck-head28">
                <Presentation size={17} />
                <b>{root.t}</b>
                <button onClick={exitDeck}>退出演示 · Esc</button>
              </div>
              <div className="deck-foot28">
                <button title="上一页" disabled={!deck.i} onClick={() => pageDeck(-1)}>
                  <Prev28 size={19} />
                </button>
                <b>{deck.i === 0 ? '全图概览' : slides[deck.i]?.t}</b>
                <span>
                  {deck.i + 1} / {slides.length}
                </span>
                <button title="下一页" disabled={deck.i === slides.length - 1} onClick={() => pageDeck(1)}>
                  <Next28 size={19} />
                </button>
              </div>
            </div>
          )}
          {curr &&
            target &&
            !edit &&
            !link &&
            !paint &&
            !pan &&
            !hand &&
            !ghost &&
            !pop &&
            !rect &&
            rel < 0 &&
            !deck &&
            wh.w >= 265 &&
            pos.x + curr.x * pos.z > 0 &&
            pos.x + curr.x * pos.z < wh.w &&
            pos.y + curr.y * pos.z > 0 &&
            pos.y + curr.y * pos.z < wh.h && (
              <div className="quick28" role="toolbar" aria-label="节点快捷操作" style={quickPosition(curr)}>
                {multi.length > 0 ? (
                  <span>{multi.length + 1} 项</span>
                ) : (
                  <button title="添加子主题" onClick={() => add()}>
                    <SquarePlus size={16} />
                  </button>
                )}
                <button
                  title="加粗所选节点"
                  aria-pressed={!!target.bold}
                  onClick={() => change({ bold: !target.bold })}
                >
                  <b>B</b>
                </button>
                <button
                  title="设置所选节点颜色"
                  onClick={() => {
                    R('样式')
                    W(false)
                    setTimeout(
                      () =>
                        document
                          .querySelector('.right input[type=color]')
                          ?.scrollIntoView({ block: 'center' }),
                      40,
                    )
                  }}
                >
                  <Palette size={16} />
                </button>
                <button title="复制选中分支" onClick={() => copyBranch()}>
                  <Copy size={16} />
                </button>
                {!multi.length && (
                  <button title="节点备注" onClick={() => note()}>
                    <StickyNote size={16} />
                  </button>
                )}
                {target.jump && (
                  <button className="chosen" title="跳转到目标节点" onClick={() => openLinked(target.jump!)}>
                    <ArrowUpRight size={16} />
                  </button>
                )}
                <button title="设置节点跳转" onClick={() => setBox28({ kind: 'jump' })}>
                  <Link2 size={16} />
                </button>
              </div>
            )}
          {inputBox && (
            <RichEditor
              key={edit}
              node={inputBox.topic}
              depth={inputBox.d}
              baseSize={inputBox.font}
              left={Math.max(5, Math.min(wh.w - 235, pos.x + inputBox.x * pos.z - 115))}
              top={Math.max(5, Math.min(wh.h - 52, pos.y + inputBox.y * pos.z - 22))}
              onClose={(v) => {
                if (v) change(v, edit)
                editing('')
              }}
            />
          )}
          {scoped && (
            <button
              className="scope25"
              onClick={() => {
                setScope('')
                requestAnimationFrame(fit)
              }}
            >
              <CornerUpLeft size={15} />
              返回整图 · {scoped.t.slice(0, 10)}
            </button>
          )}
          <div className="viewtag">
            <button
              title="选择结构"
              onClick={() => {
                W(false)
                L('结构')
                P(common.includes(doc.k) ? '常用' : '全部')
                Q('')
              }}
            >
              <Workflow size={15} />
              {layouts[doc.k]}
              <ChevronDown size={13} />
            </button>
          </div>

          {link && (
            <button className="banner" onClick={() => linking('')}>
              {link === '@start' ? '请选择关联线起点' : '请选择目标节点'} <X size={15} />
            </button>
          )}
          {paint && (
            <button className="banner" onClick={() => brush(null)}>
              单击目标节点应用样式 · 取消
            </button>
          )}
          {rel >= 0 && doc.links[rel] && (
            <div className="relbar">
              <input
                placeholder="关联线名称"
                value={doc.links[rel][2]?.title || ''}
                maxLength={200}
                onChange={(e) => updateRelation(rel, { title: e.target.value })}
              />
              <input
                type="color"
                title="关联线颜色"
                value={doc.links[rel][2]?.color || '#ee8d34'}
                onChange={(e) => updateRelation(rel, { color: e.target.value })}
              />
              <select
                title="粗细"
                value={doc.links[rel][2]?.width || 2}
                onChange={(e) => updateRelation(rel, { width: +e.target.value })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}px
                  </option>
                ))}
              </select>
              <button onClick={() => updateRelation(rel, { dash: doc.links[rel][2]?.dash === false })}>
                {doc.links[rel][2]?.dash === false ? '实线' : '虚线'}
              </button>
              <button
                className={doc.links[rel][2]?.arrow === false ? '' : 'chosen'}
                onClick={() => updateRelation(rel, { arrow: doc.links[rel][2]?.arrow === false })}
              >
                箭头
              </button>
              <button title="删除关联线" onClick={removeRelation}>
                <Trash size={16} />
              </button>
              <button title="完成" onClick={() => relation(-1)}>
                <Check size={16} />
              </button>
            </div>
          )}
          {pages.length > 1 && <SheetTabs pages={pages} active={root.id} onSelect={switchSheet} />}
          {pop === 'blank' && (
            <div className="float" style={{ position: 'fixed', left: ctx.x, top: ctx.y }}>
              <Actions
                items={[
                  ['自由主题', Move, () => free(anchor.current)],
                  ['粘贴分支', Clipboard, pasteBranch, !clipboard.current],
                  ['全选节点', SquareDashed, selectAllNodes, false, 'Ctrl A'],
                  [
                    '回到中心主题',
                    Focus,
                    () => {
                      focus(root.id)
                      menu('')
                    },
                  ],
                  [
                    '适应画布',
                    Scan,
                    () => {
                      fit()
                      menu('')
                    },
                  ],
                ]}
              />
            </div>
          )}
          <div className="stats" style={wh.w < 555 ? { display: 'none' } : undefined}>
            <span>
              {multi.length ? '已选 ' + (multi.length + 1) + ' / ' : ''}
              {nodes.length} 个节点
            </span>
            {wh.w >= 670 && (
              <>
                <i />
                {charCount} 字
              </>
            )}
          </div>
          {mini && (
            <div className="minimap">
              <svg
                viewBox={[
                  sceneBounds.l - 20,
                  sceneBounds.t - 20,
                  sceneBounds.w + 40,
                  sceneBounds.h + 40,
                ].join(' ')}
                width="100%"
                height="100%"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  jump(e)
                }}
                onPointerMove={(e) => {
                  if (e.buttons) jump(e)
                }}
              >
                {miniature}
                <rect
                  x={-pos.x / pos.z}
                  y={-pos.y / pos.z}
                  width={wh.w / pos.z}
                  height={wh.h / pos.z}
                  fill="#2878f818"
                  stroke="#2878f8"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </div>
          )}
          <div className={wh.w < 415 ? 'zoom compact292' : 'zoom'}>
            <div className="yz-ui pointer292">
              <div className="yz-segment" role="group" aria-label="左键操作">
                <button
                  title={shortcut('框选节点 · 左键拖空白，Ctrl 追加，右键或按住空格拖动平移')}
                  aria-label="框选"
                  aria-pressed={!hand}
                  onClick={() => choosePanMode(false)}
                >
                  <MousePointer2 />
                  <span>框选</span>
                </button>
                <button
                  title="拖动画布 · 左键平移，按住 Shift 在空白处临时框选"
                  aria-label="平移"
                  aria-pressed={hand}
                  onClick={() => choosePanMode(true)}
                >
                  <Hand />
                  <span>平移</span>
                </button>
              </div>
            </div>
            <button title="小地图" className={mini ? 'chosen' : ''} onClick={() => mapOn(!mini)}>
              <MapIcon />
            </button>
            <button title="回到中心主题" onClick={() => focus(root.id)}>
              <Focus />
            </button>
            <i />
            <button title="缩小" onClick={() => zoom(pos.z / 1.15)}>
              <Minus />
            </button>
            <button title="实际大小" onClick={() => zoom(1)}>
              {Math.round(pos.z * 100)}%
            </button>
            <button title="放大" onClick={() => zoom(pos.z * 1.15)}>
              <Plus />
            </button>
            <i />
            <button title={shortcut('适应画布 Ctrl 0')} onClick={fit}>
              <Scan />
            </button>
            <button title={wide ? '退出专注' : '专注模式'} onClick={() => W(!wide)}>
              {wide ? <Minimize /> : <Maximize />}
            </button>
          </div>
          {pop === 'ctx' && (
            <div className="float" style={{ position: 'fixed', ...{ left: ctx.x, top: ctx.y } }}>
              <Actions
                items={[
                  ['关联线', Waypoints, beginLink],
                  [
                    '就此主题问 AI',
                    MessageSquareText,
                    () => {
                      menu('')
                      const id = ctx.topicId
                      if (!id || !nodes.some((n) => n.id === id)) return
                      multiple([])
                      select(id)
                      setAiTopicRequest((v) => v + 1)
                      L('AI 对话')
                      W(false)
                    },
                  ],
                  [
                    '插入图片',
                    Image,
                    () => {
                      menu('')
                      media.current?.click()
                    },
                  ],
                  [
                    '移为自由主题',
                    Move,
                    () => {
                      if (curr) floatNode(sel, { x: curr.x + 110, y: curr.y + 80 })
                    },
                    target === root,
                  ],
                  ['添加子主题', SquarePlus, () => add(), false, 'Tab'],
                  ['备注', StickyNote, () => note()],
                  ...extras,
                ]}
              />
            </div>
          )}
        </div>

        {right && !wide && (
          <aside className="right">
            <div className="tabs">
              {tabs.map((t) => (
                <button className={right === t ? 'on' : ''} key={t} onClick={() => R(t)}>
                  {t}
                </button>
              ))}
            </div>
            <div className="scroll" key={right}>
              {right === '配色' && (
                <>
                  <h3>主题配色</h3>
                  <div className="grid colors">
                    {themes.map(([name, ...c], i) => (
                      <button
                        key={name}
                        className={doc.theme === i ? 'active' : ''}
                        onClick={() => patch({ theme: i })}
                      >
                        <div className="mini" style={{ backgroundColor: c[5] }}>
                          <Mini k={1} theme={i} rain={doc.rainbow} />
                          {i === doc.theme && (
                            <span>
                              <Check size={11} strokeWidth={3} />
                            </span>
                          )}
                        </div>
                        {name}
                      </button>
                    ))}
                  </div>
                  <hr />
                  {toggleRow('彩虹分支', doc.rainbow, () => patch({ rainbow: !doc.rainbow }))}
                  {doc.rainbow && (
                    <div className="swatches">
                      {[0, 3, 1, 2, 4, 5].map((i) => (
                        <span style={{ background: themes[i][1] }} key={i} />
                      ))}
                    </div>
                  )}
                </>
              )}
              {right === '骨架' && (
                <>
                  <h3>主题骨架</h3>
                  {options('节点形状', ['圆角', '胶囊', '方角'], doc.shape, (shape) => patch({ shape }))}
                  {options(
                    '分支线条',
                    ['曲线', '折线', '直线', '圆角折线'],
                    ['曲线', '折线', '直线', '圆角折线'].indexOf(doc.line),
                    (i) => patch({ line: ['曲线', '折线', '直线', '圆角折线'][i] }),
                  )}
                  <hr />
                  <h3>结构分类</h3>
                  <div className="outline">
                    {categories.map(([name, ...items]) => (
                      <button
                        key={name}
                        className={items.includes(layouts[doc.k]) ? 'chosen' : ''}
                        onClick={() => {
                          go(layouts.indexOf(items[0]))
                          L('结构')
                          P('全部')
                          Q('')
                        }}
                      >
                        <Workflow size={15} />
                        {name}
                        <ChevronRight size={14} />
                      </button>
                    ))}
                  </div>
                </>
              )}
              {right === '画布' && (
                <>
                  <h3>全局配置</h3>
                  {toggleRow('同级主题对齐', !!doc.align, () => patch({ align: !doc.align }))}
                  {toggleRow('显示点阵', doc.dots, () => patch({ dots: !doc.dots }))}
                  {toggleRow('彩虹分支', doc.rainbow, () => patch({ rainbow: !doc.rainbow }))}
                  <hr />
                  <h3>节点间距</h3>
                  {slider('水平间距', 'dx', 20, 150)}
                  {slider('垂直间距', 'dy', 8, 90)}
                  <button className="new" onClick={() => patch({ dx: 49, dy: 30 })}>
                    重置间距
                  </button>
                  <button className="new" onClick={() => patch({ dx: 32, dy: 10 })}>
                    一键紧凑布局
                  </button>
                  <hr />
                  <button className="new" onClick={() => changeLevel('all')}>
                    展开全部
                  </button>
                  <button className="new" onClick={() => changeLevel(1)}>
                    收起至一级
                  </button>
                  <button className="new" onClick={() => changeLevel(0)}>
                    全部收起
                  </button>
                  <button className="new" onClick={() => showFonts(true)}>
                    统一全图字体
                  </button>
                </>
              )}
              {right === '样式' &&
                (!target || !curr ? (
                  <div className="empty">
                    <MousePointer2 size={26} />
                    <p>选择节点后调整样式</p>
                  </div>
                ) : (
                  <>
                    <h3>节点样式 {multi.length ? ' · 已选 ' + (multi.length + 1) + ' 个' : ''}</h3>
                    <details open>
                      <summary>形状</summary>
                      <ShapeGrid n={target} change={change} />
                    </details>
                    <div className="format">
                      {(
                        [
                          ['B', 'bold'],
                          ['I', 'italic'],
                          ['U', 'underline'],
                          ['S', 'strike'],
                          ['竖排', 'vertical'],
                        ] as const
                      ).map(([name, k]) => (
                        <button
                          key={k}
                          className={(target[k] ?? (k === 'bold' && curr.d < 2)) ? 'chosen' : ''}
                          onClick={() => change({ [k]: !(target[k] ?? (k === 'bold' && curr.d < 2)) })}
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                    <label>
                      字体
                      <select
                        value={target.font || ''}
                        onChange={(e) => change({ font: e.target.value || undefined })}
                      >
                        <option value="">默认字体</option>
                        {target.font && !fontAvailable(target.font) && (
                          <option value={target.font} disabled>
                            {fontLabel(target.font)}（未载入）
                          </option>
                        )}
                        {availableFonts().map((k) => (
                          <option key={k} value={k}>
                            {fontLabel(k)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {options('文本对齐', ['左', '中', '右'], target.align ?? 1, (align) => change({ align }))}
                    {target.pic ? (
                      <>
                        <label>
                          图片宽度<b>{target.pw}</b>
                          <input
                            type="range"
                            min={32}
                            max={1200}
                            value={target.pw || 150}
                            onChange={(e) => change({ pw: +e.target.value })}
                          />
                        </label>
                        {toggleRow('图片在文字下方', !!target.below, () => change({ below: !target.below }))}
                        <button className="new" onClick={() => media.current?.click()}>
                          替换图片
                        </button>
                        <button
                          className="new"
                          onClick={() => change({ pic: undefined, ratio: undefined, pw: undefined })}
                        >
                          移除图片
                        </button>
                      </>
                    ) : (
                      <button className="new" onClick={() => media.current?.click()}>
                        <Image size={16} />
                        插入图片
                      </button>
                    )}
                    {target.attachment && (
                      <>
                        <button
                          className="new"
                          onClick={() =>
                            download(
                              new Blob([decode(target.attachment!.data)]),
                              '-' + target.attachment!.name,
                            )
                          }
                        >
                          另存附件
                        </button>
                        <button className="new" onClick={() => change({ attachment: undefined })}>
                          移除附件
                        </button>
                      </>
                    )}
                    <label>
                      分支结构
                      <select
                        value={target.layout ?? -1}
                        disabled={
                          !curr.d ||
                          (!target.float &&
                            ((doc.k >= 27 && doc.k <= 30) ||
                              (curr.d === 1 && (doc.k === 16 || doc.k === 17))))
                        }
                        onChange={(e) => {
                          change({ layout: +e.target.value < 0 ? undefined : +e.target.value })
                          requestAnimationFrame(fit)
                        }}
                      >
                        <option value={-1}>跟随导图</option>
                        {layouts.map((_, k) => (
                          <option value={k} key={k}>
                            {layouts[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <details>
                      <summary>边框与连线</summary>
                      <label>
                        边框颜色
                        <input
                          type="color"
                          value={target.border || palette[1]}
                          onChange={(e) => change({ border: e.target.value })}
                        />
                      </label>
                      <label>
                        边框宽度<b>{target.borderW ?? 1}</b>
                        <input
                          type="range"
                          min="0"
                          max="8"
                          value={target.borderW ?? 1}
                          onChange={(e) => change({ borderW: +e.target.value })}
                        />
                      </label>
                      {toggleRow('虚线边框', !!target.dashed, () => change({ dashed: !target.dashed }))}
                      <label>
                        分支颜色
                        <input
                          type="color"
                          value={target.branch || palette[1]}
                          onChange={(e) => change({ branch: e.target.value })}
                        />
                      </label>
                      <label>
                        连线宽度<b>{target.branchW ?? 2}</b>
                        <input
                          type="range"
                          min="1"
                          max="8"
                          value={target.branchW ?? 2}
                          onChange={(e) => change({ branchW: +e.target.value })}
                        />
                      </label>
                      {toggleRow('虚线分支', !!target.branchDash, () =>
                        change({ branchDash: !target.branchDash }),
                      )}
                      <label>
                        连线
                        <select
                          value={target.branchStyle || doc.line}
                          onChange={(e) => change({ branchStyle: e.target.value })}
                        >
                          {['直线', '折线', '圆角折线', '曲线'].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                    </details>
                    <label>
                      填充不透明度<b>{target.alpha ?? 100}%</b>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={target.alpha ?? 100}
                        onChange={(e) => change({ alpha: +e.target.value })}
                      />
                    </label>
                    <label>
                      文本宽度<b>{target.width || '自动'}</b>
                      <input
                        type="range"
                        min="48"
                        max="510"
                        value={target.width || 235}
                        onChange={(e) => change({ width: +e.target.value })}
                      />
                    </label>
                    <div className="option">
                      图标
                      <div className="icons">
                        {symbols.map((I, i) => (
                          <button
                            className={target.icon === i ? 'chosen' : ''}
                            key={i}
                            title="再次点击移除"
                            onClick={() => change({ icon: target.icon === i ? undefined : i })}
                          >
                            <I size={18} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <label>
                      节点填充
                      <input
                        type="color"
                        value={target.fill || (!curr.d ? palette[1] : curr.d === 1 ? palette[2] : palette[6])}
                        onChange={(e) => change({ fill: e.target.value })}
                      />
                    </label>
                    <label>
                      文字颜色
                      <input
                        type="color"
                        value={target.ink || (!curr.d ? '#ffffff' : curr.d === 1 ? palette[3] : palette[4])}
                        onChange={(e) => change({ ink: e.target.value })}
                      />
                    </label>
                    <label>
                      字号 <b>{curr.font}</b>
                      <input
                        type="range"
                        min={11}
                        max={34}
                        value={curr.font}
                        onChange={(e) => change({ size: +e.target.value })}
                      />
                    </label>
                    {toggleRow('加粗', target.bold ?? curr.d < 2, () =>
                      change({ bold: !(target.bold ?? curr.d < 2) }),
                    )}
                    {toggleRow('外框', !!target.frame, () => change({ frame: !target.frame }))}
                    {toggleRow('设为任务', target.task != null, () =>
                      change({ task: target.task == null ? false : undefined }),
                    )}
                    <button className="new" onClick={() => note()}>
                      编辑备注
                    </button>
                    <button
                      className="new"
                      onClick={() =>
                        change({
                          fill: undefined,
                          ink: undefined,
                          bold: undefined,
                          size: undefined,
                          frame: false,
                          runs: undefined,
                          branchStyle: undefined,
                          branch: undefined,
                          branchW: undefined,
                          branchDash: false,
                          italic: false,
                          vertical: false,
                          underline: false,
                          strike: false,
                          shape: undefined,
                          align: undefined,
                          border: undefined,
                          borderW: undefined,
                          dashed: false,
                          alpha: undefined,
                          width: undefined,
                          font: undefined,
                        })
                      }
                    >
                      重置样式
                    </button>
                  </>
                ))}
            </div>
          </aside>
        )}
      </div>
      {request && (
        <ImportDialog
          request={request}
          destination={(target || root).t}
          close={() => setImport(null)}
          apply={insert}
          onRefresh={refreshItems}
          asImage={(f) => void insertFile(f)}
        />
      )}
      {box28 && (
        <Dialog28
          box={box28}
          close={() => setBox28(undefined)}
          versions={versions}
          snap={() => snapshot('手动保存')}
          restore={restore}
          pages={pages}
          id={sel}
          link={target?.jump}
          assign={(jump) => {
            updateOne(sel, { jump })
            setBox28(undefined)
          }}
          apply={confirmRefresh}
        />
      )}
      {preview && (
        <div className="veil picture" onClick={() => view('')}>
          <img src={preview} alt="原图预览" />
          <button title="关闭大图">
            <X size={22} />
          </button>
        </div>
      )}
      {busy && (
        <div className="veil">
          <div className="toast">正在读取导图与图片…</div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
      {modal && (
        <div
          className="veil"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) dialog('')
          }}
        >
          <section className="dialog">
            <div className="heading">
              {modal}
              <button onClick={() => dialog('')}>
                <X size={17} />
              </button>
            </div>
            {modal !== '快捷键' ? (
              <>
                <textarea
                  maxLength={
                    modal === '备注' ? 100000 : modal === '超链接' ? 8192 : Math.max(text.length, 2000)
                  }
                  autoFocus
                  value={text}
                  onChange={(e) => write(e.target.value)}
                  placeholder={
                    modal === '分组外框'
                      ? '外框标题（可留空，自动包含所选同级之间的分支）'
                      : modal === '超链接'
                        ? 'https://…'
                        : '输入' + modal
                  }
                />
                {modal === '超链接' && text.trim() && (
                  <button
                    className="new"
                    onClick={() =>
                      navigator.clipboard ? navigator.clipboard
                        .writeText(text.trim())
                        .then(() => say('已复制链接'))
                        .catch(() => say(shortcut('请选择文字后按 Ctrl+C 复制')))
                      : say(shortcut('请选择文字后按 Ctrl+C 复制'))
                    }
                  >
                    复制链接
                  </button>
                )}
                {location.protocol === 'file:' && !macApp &&
                  modal === '超链接' &&
                  /^https?:\/\/[^\s]+$/i.test(text.trim()) && (
                    <button
                      className="new"
                      onClick={() => window.open(text.trim(), '_blank', 'noopener,noreferrer')}
                    >
                      在浏览器打开
                    </button>
                  )}
                {modal === '分组外框' && boundary.current && boundary.current.index >= 0 && (
                  <button className="new" onClick={() => applyGroup(true)}>
                    移除外框
                  </button>
                )}
                <button
                  className="blue"
                  onClick={() => {
                    if (modal === '分组外框') applyGroup()
                    else if (modal === '画布名称') patch({ title: text.trim() })
                    else
                      change({
                        [modal === '标签'
                          ? 'tag'
                          : modal === '描述'
                            ? 'desc'
                            : modal === '超链接'
                              ? 'url'
                              : 'note']: modal === '备注' ? text : text.trim(),
                      })
                    dialog('')
                  }}
                >
                  完成
                </button>
              </>
            ) : (
              <>
                {[
                  ['子主题', 'Tab'],
                  ['同级主题', 'Enter'],
                  ['上级主题', 'Shift + Tab'],
                  ['演示模式', 'F8 · 方向键翻页 · Esc 退出'],
                  ['拖动分支', '逻辑图和架构图可保留层级移动'],
                  ['移为自由主题', 'Shift + 拖到空白处'],
                  ['取消拖动', 'Esc'],
                  ['拖动对齐', '按住 Alt 临时取消吸附'],
                  ['编辑文字', '双击 / F2'],
                  ['移动分支', '拖至新父节点'],
                  ['调整同级顺序', 'Alt + ↑ / ↓'],
                  ['移动画布', isMac ? '双指滑动 / 空格 + 拖动' : '右键拖动 / 空格 + 左键拖动'],
                  ...(isMac ? [['缩放画布', '双指捏合 / ⌘ + 滚轮'], ['删除分支', 'Delete（⌫）']] : []),
                  ['自由主题', isMac ? '双击空白' : '双击空白 / Insert'],
                  ['插入图片', '拖放 / Ctrl + V'],
                  ['框选节点', '左键拖空白，平移模式下加 Shift'],
                  ['追加选择', 'Ctrl + 单击或框选'],
                  ['全选节点', 'Ctrl + A（含折叠节点）'],
                  ['局部文字样式', '双击后选中文字'],
                  ['大纲调整层级', 'Tab / Shift + Tab'],
                  ['移动到同级', '拖到目标上沿或下沿'],
                  ['另存 XMind', 'Ctrl + Shift + S'],
                  ['折叠或展开', 'F4'],
                  ['撤销 / 重做', 'Ctrl + Z / Y'],
                  ['查找', 'Ctrl + F'],
                  ['适应画布', 'Ctrl + 0'],
                  ['保存本地副本', 'Ctrl + S'],
                  ['退出专注 / 取消', 'Esc'],
                ].map(([a, b]) => (
                  <label key={a}>
                    {a}
                    <kbd>{shortcut(b)}</kbd>
                  </label>
                ))}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  )
}
async function start() {
  await restoreFonts().catch(() => {})
  try {
    await connect()
    const d = await readCache(storageKey)
    if (d) initial = clean(d)
    historyItems = ((await readCache(storageKey + '-history')) || []).slice(0, 6).map(clean)
  } catch {
    cacheProblem = true
  }
  createRoot(document.getElementById('root')!).render(<App />)
}
void start()
