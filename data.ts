import type { Topic } from './layout'
import { validFont } from './fonts292.ts'
import { cleanRuns } from './rich.ts'
export const themes = [
  ['晴空蓝', '#2878F8', '#E6F0FF', '#1658BD', '#243958', '#78A9FC', '#ffffff'],
  ['薄荷绿', '#09A78A', '#DDF7F0', '#087B67', '#244740', '#61CBBB', '#ffffff'],
  ['暮光紫', '#8060EF', '#F0EBFF', '#6242BE', '#392E56', '#AF99FD', '#ffffff'],
  ['日落橙', '#F68039', '#FFF0DF', '#BE581F', '#543C2A', '#FFB976', '#ffffff'],
  ['珊瑚粉', '#EA6289', '#FFEAF1', '#B53D62', '#523043', '#FB96B0', '#ffffff'],
  ['湖水青', '#0C9FC6', '#DCF6FE', '#007A99', '#253D50', '#72CCE4', '#ffffff'],
  ['松石墨', '#355569', '#E1EDF1', '#335469', '#283C4D', '#7AA3B2', '#ffffff'],
  ['深海蓝', '#478AFB', '#283F68', '#C2DDFF', '#E3ECFA', '#7DABFF', '#15223B'],
]
export const templates = [
  [
    '新品上市计划',
    ['市场调研', '细分人群画像', '竞品价格带', '用户需求分析'],
    ['产品定位', '核心卖点提炼', '定价与利润测算', '差异化策略'],
    ['内容准备', '主图与详情页', '短视频脚本', '买家秀素材'],
    ['推广投放', '搜索关键词', '人群定向测试', '投放效果复盘'],
  ],
  [
    '大促作战计划',
    ['筹备期', '确定主推款', '备货与库存'],
    ['预热期', '蓄水加购', '老客触达'],
    ['爆发期', '实时调价', '直播联动'],
    ['复盘期', '渠道归因', '退货分析'],
  ],
  [
    '竞品拆解',
    ['商品力', '规格组合', '核心功能'],
    ['价格力', '到手价', '赠品策略'],
    ['流量', '搜索词', '推荐场景'],
    ['口碑', '好评卖点', '差评痛点'],
  ],
  [
    '客服接待流程',
    ['售前', '了解需求', '介绍规格'],
    ['售中', '核对订单', '发货时效'],
    ['售后', '查询物流', '退换货处理'],
  ],
] as [string, ...string[][]][]
export const uid = () => crypto.randomUUID()
export const topic = (t: string, c: Topic[] = [], icon?: number): Topic => ({ id: uid(), t, c, icon })
export type Relation = {
  title?: string
  color?: string
  width?: number
  dash?: boolean
  arrow?: boolean
  offset?: number
  offsetX?: number
}
export type Pair = [string, string, Relation?]
export type Page = { root: Topic; k: number; links: Pair[]; title?: string; sid?: string; index?: number }
export type Doc = Page & {
  theme: number
  rainbow: boolean
  dx: number
  dy: number
  dots: boolean
  shape: number
  line: string
  align?: boolean
  pages?: Page[]
  format?: 'xml' | 'json'
}
export const seed = (i = 0): Doc => {
  const [name, ...bs] = templates[i] ?? ['中心主题']
  return {
    root: topic(
      name,
      bs.map(([title, ...ls], j) =>
        topic(
          title,
          ls.map((t) => topic(t)),
          j + 1,
        ),
      ),
      0,
    ),
    k: i === 1 ? 9 : i === 3 ? 0 : 1,
    theme: 0,
    rainbow: false,
    dx: 49,
    dy: 30,
    dots: true,
    shape: 0,
    line: '曲线',
    links: [] as [string, string][],
  }
}

export function all(t: Topic): Topic[] {
  return [t, ...t.c.flatMap(all)]
}
export function clean(o: any): Doc {
  let count = 0
  const ids = new Set<string>()
  function parse(v: any, d: number): Topic {
    if (
      d > 96 ||
      ++count > 6500 ||
      typeof v?.t !== 'string' ||
      v.t.length > 10000 ||
      !Array.isArray(v.c) ||
      typeof v.id !== 'string' ||
      !v.id ||
      v.id.length > 256 ||
      ids.has(v.id)
    )
      throw Error()
    ids.add(v.id)
    const n: Topic = { id: v.id, t: v.t, c: v.c.map((x: any) => parse(x, d + 1)) }
    const runs = cleanRuns(v.runs, n.t)
    if (typeof v.jump === 'string' && v.jump.length <= 256) n.jump = v.jump
    if (v.metrics && typeof v.metrics === 'object') {
      const a = v.metrics,
        m: NonNullable<Topic['metrics']> = {}
      const okDay = (s: any) =>
        typeof s === 'string' &&
        /^\d{4}-\d\d-\d\d$/.test(s) &&
        Number.isFinite(Date.parse(s)) &&
        new Date(s).toISOString().slice(0, 10) === s
      if (okDay(a.date)) m.date = a.date
      const amounts = ['impressions', 'clicks', 'visitors', 'orders', 'paid'] as const
      const valid = (v: any) => Number.isFinite(v) && v >= 0 && v <= 1e15
      for (const k of amounts) if (valid(a[k])) m[k] = a[k]
      if (typeof a.formula === 'string') m.formula = a.formula.slice(0, 512)
      if (typeof a.label === 'string') m.label = a.label.slice(0, 120)
      if (typeof a.percent === 'boolean') m.percent = a.percent
      if (Array.isArray(a.history))
        m.history = a.history
          .filter((d: any) => okDay(d?.date))
          .slice(-30)
          .map((d: any) => {
            const day: import('./layout').Sample = { date: d.date }
            for (const k of [...amounts, 'spend', 'revenue', 'price', 'sales'] as const)
              if (valid(d[k])) day[k] = d[k]
            return day
          })
      if (Object.keys(m).length) n.metrics = m
    }
    if (runs?.length) n.runs = runs
    if (v.product && typeof v.product === 'object') {
      const p: NonNullable<Topic['product']> = {}
      for (const k of ['platform', 'sku', 'shop', 'point', 'imageUrl'] as const)
        if (typeof v.product[k] === 'string') p[k] = v.product[k].slice(0, k === 'imageUrl' ? 6000 : 2000)
      for (const k of ['price', 'sales', 'cost', 'promo', 'pack', 'shipping', 'fee'] as const)
        if (Number.isFinite(v.product[k]) && v.product[k] >= 0 && v.product[k] <= (k === 'fee' ? 100 : 1e15))
          p[k] = v.product[k]
      n.product = p
    }
    if (v.ad && typeof v.ad === 'object') {
      const ad: NonNullable<Topic['ad']> = {}
      for (const k of ['spend', 'revenue', 'target'] as const)
        if (Number.isFinite(v.ad[k]) && v.ad[k] >= 0 && v.ad[k] <= 1e15) ad[k] = v.ad[k]
      if (Object.keys(ad).length) n.ad = ad
    }
    if (typeof v.owner === 'string') n.owner = v.owner.slice(0, 100)
    if (typeof v.due === 'string' && /^\d{4}-\d\d-\d\d$/.test(v.due)) n.due = v.due
    if (Number.isInteger(v.priority) && v.priority >= 0 && v.priority <= 3) n.priority = v.priority
    if (Number.isFinite(v.progress) && v.progress >= 0 && v.progress <= 100)
      n.progress = Math.round(v.progress)
    for (const key of ['fill', 'ink', 'branch', 'border'] as const)
      if (/^#[a-fA-F0-9]{6}$/.test(v[key])) n[key] = v[key]
    if (typeof v.note === 'string') n.note = v.note.slice(0, 100000)
    if (Number.isInteger(v.icon) && v.icon >= 0 && v.icon < 8) n.icon = v.icon
    if (Number.isInteger(v.size) && v.size >= 10 && v.size <= 36) n.size = v.size
    for (const key of [
      'bold',
      'task',
      'fold',
      'frame',
      'below',
      'vertical',
      'italic',
      'underline',
      'strike',
      'branchDash',
      'dashed',
      'number',
    ] as const)
      if (typeof v[key] === 'boolean') n[key] = v[key]
    for (const k of ['summaryRange', 'summary', 'groupLabel', 'tag', 'desc', 'url'] as const)
      if (typeof v[k] === 'string') n[k] = v[k].slice(0, k === 'url' ? 8192 : 2000)
    if (Array.isArray(v.markers)) n.markers = v.markers.filter((s: any) => typeof s === 'string').slice(0, 20)
    if (Array.isArray(v.boundaries)) {
      const ok = new Set(n.c.filter((c) => !c.float && !c.summary).map((c) => c.id))
      n.boundaries = v.boundaries
        .slice(0, n.c.length * 2)
        .map((b: any) => ({
          title: typeof b?.title === 'string' ? b.title.slice(0, 120) : '',
          ids: Array.isArray(b?.ids) ? b.ids.filter((id: string) => ok.has(id)) : [],
        }))
        .filter((b: any) => b.ids.length)
    }
    if (typeof v.pic === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v.pic))
      n.pic = v.pic
    if (
      typeof v.attachment?.name === 'string' &&
      typeof v.attachment.data === 'string' &&
      /^[a-zA-Z0-9+/=]+$/.test(v.attachment.data)
    )
      n.attachment = { name: v.attachment.name, data: v.attachment.data }
    if (v.offset && [v.offset.x, v.offset.y].every((a) => Number.isFinite(a) && Math.abs(a) < 1e7))
      n.offset = { x: v.offset.x, y: v.offset.y }
    if (v.float && [v.float.x, v.float.y].every((a) => Number.isFinite(a) && Math.abs(a) < 1e7))
      n.float = { x: v.float.x, y: v.float.y }
    if (validFont(v.font)) n.font = v.font
    if (['直线', '折线', '圆角折线', '曲线'].includes(v.branchStyle)) n.branchStyle = v.branchStyle
    for (const [k, min, max] of [
      ['shape', 0, 26],
      ['layout', 0, 38],
      ['align', 0, 2],
      ['width', 40, 700],
      ['alpha', 0, 100],
      ['pw', 24, 1200],
      ['ratio', 0.01, 100],
      ['borderW', 0, 10],
      ['branchW', 0, 10],
    ] as const)
      if (Number.isFinite(v[k]) && v[k] >= min && v[k] <= max && (k === 'ratio' || Number.isInteger(v[k])))
        n[k] = v[k]
    return n
  }
  const page = (v: any): Page => {
    const root = parse(v.root, 0)
    const pageIds = new Set(all(root).map((n) => n.id))
    const links: Pair[] = []
    if (Array.isArray(v.links))
      for (const p of v.links.slice(0, 6000)) {
        if (!Array.isArray(p) || p[0] === p[1] || !pageIds.has(p[0]) || !pageIds.has(p[1])) continue
        const r = p[2] || {},
          a: Relation = {}
        if (typeof r.title === 'string') a.title = r.title.slice(0, 400)
        if (/^#[0-9a-f]{6}$/i.test(r.color)) a.color = r.color
        for (const k of ['width', 'offset', 'offsetX'] as const)
          if (Number.isFinite(r[k]) && Math.abs(r[k]) < 100000) a[k] = r[k]
        for (const k of ['dash', 'arrow'] as const) if (typeof r[k] === 'boolean') a[k] = r[k]
        links.push(p[2] ? [p[0], p[1], a] : [p[0], p[1]])
      }
    const d: Page = { root, k: Number.isInteger(v.k) && v.k >= 0 && v.k < 39 ? v.k : 1, links }
    if (typeof v.title === 'string') d.title = v.title
    if (typeof v.sid === 'string') d.sid = v.sid
    if (Number.isInteger(v.index)) d.index = v.index
    return d
  }
  const base = seed(),
    active = page(o)
  const num = (key: 'k' | 'theme' | 'dx' | 'dy' | 'shape', min: number, max: number) =>
    Number.isInteger(o[key]) && o[key] >= min && o[key] <= max ? o[key] : base[key]
  return {
    ...active,
    ...(o.align ? { align: true } : {}),
    ...(Array.isArray(o.pages) ? { pages: o.pages.map(page) } : {}),
    ...(o.format === 'xml' || o.format === 'json' ? { format: o.format } : {}),
    theme: num('theme', 0, themes.length - 1),
    dx: num('dx', 20, 150),
    dy: num('dy', 8, 90),
    shape: num('shape', 0, 2),
    line: ['曲线', '折线', '直线', '圆角折线'].includes(o.line) ? o.line : '曲线',
    dots: o.dots !== false,
    rainbow: !!o.rainbow,
  }
}
