import type { Topic } from './layout.ts'
import type { Page } from './data.ts'
import { adTotals, money, ratio } from './commerce.ts'
import { validDate } from './metrics.ts'

export type AIRange = 'none' | 'topic' | 'branch' | 'sheet' | 'map'
export type MapContext = {
  text: string
  sent: number
  total: number
  sheets: number
  shortened: number
  partial: boolean
  metrics: boolean
}

export const rangeNames = {
  none: '仅提问',
  topic: '当前主题',
  branch: '整个分支',
  sheet: '当前画布',
  map: '整份导图',
} as const

// Reserve space in the 256 KiB desktop envelope for the system prompt, chat, URL and model.
// JSON string escaping (including quotes, backslashes and line breaks) also consumes bytes.
const encoder = new TextEncoder()
export const jsonBytes = (s: string) => encoder.encode(JSON.stringify(s)).byteLength - 2
export const contextBudget = 190 * 1024
const empty: MapContext = {
  text: '',
  total: 0,
  sent: 0,
  sheets: 0,
  shortened: 0,
  partial: false,
  metrics: false,
}
type Totals = ReturnType<typeof adTotals>

function metricFields(n: Topic, totals?: Totals) {
  if (!totals) return ''
  const fields: string[] = []
  function add(label: string, value?: number, currency = false) {
    if (value != null && Number.isFinite(value)) fields.push(label + ' ' + (currency ? money(value) : value))
  }
  const m = n.metrics
  if (validDate(m?.date)) fields.push(m.date)
  add('售价', n.product?.price, true)
  add('销量', n.product?.sales)
  add('展现', m?.impressions)
  add('点击', m?.clicks)
  add('访客', m?.visitors)
  add('订单', m?.orders)
  add('支付金额', m?.paid, true)
  const ad = totals.get(n.id)
  if (!ad?.children) {
    add('推广花费', n.ad?.spend, true)
    add('归因成交', n.ad?.revenue, true)
    if (ad?.roas != null) fields.push('投产比 ' + ratio(ad.roas))
  }
  add('目标投产比', n.ad?.target)
  return fields.length ? ' ｜ ' + fields.join('，') : ''
}

function adSummary(root: Topic, totals?: Totals) {
  const summary = totals?.get(root.id)
  if (!summary?.children) return ''
  const amounts = summary.count
    ? '已配对 ' + summary.count + ' 条，花费 ' + money(summary.spend) + '，归因成交 ' + money(summary.revenue)
    : '无完整金额对'
  const status = summary.missing
    ? '缺金额 ' + summary.missing + ' 条，投产比未计算'
    : '投产比 ' + ratio(summary.roas)
  return '整支推广汇总（本地计算，含折叠节点，只计最深明细） ' + amounts + '，' + status + '\n'
}

function clean(s: string) {
  return s
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '〔链接略〕')
    .replace(/[\s\u0000-\u001f]+/g, ' ')
    .trim()
}
function shorten(s: string, limit: number) {
  if (s.length <= limit) return s
  // Keep distinguishing suffixes (such as numbered sections) in long sibling headings.
  const suffix = Math.floor(limit / 3)
  return (
    s.slice(0, limit - suffix - 1).replace(/[\uD800-\uDBFF]$/, '') +
    '…' +
    s.slice(-suffix).replace(/^[\uDC00-\uDFFF]/, '')
  )
}

type Entry = {
  parent?: Entry
  prefix: string
  title: string
  suffix: string
  fields: boolean
  line?: string
  cut?: boolean
  shortName?: boolean
  minLength: number
}

// If titles cannot all fit, reserve the roots before lower levels. At each depth,
// take turns across the main branches. Finally render in the original tree order.
function roundRobin(groups: Entry[][]) {
  const ordered: Entry[] = []
  let active = groups
  for (let i = 0; active.length; i++) {
    const next: Entry[][] = []
    for (const group of active) {
      ordered.push(group[i])
      if (group.length > i + 1) next.push(group)
    }
    active = next
  }
  return ordered
}

export function prepareMap(
  topic: Topic,
  mode: AIRange,
  includeMetrics: boolean,
  sheet?: Pick<Page, 'root' | 'title'>,
  pages?: Pick<Page, 'root' | 'title'>[],
): MapContext {
  if (mode === 'none') return empty
  const sources =
    mode === 'map'
      ? pages
      : mode === 'sheet'
        ? sheet
          ? [sheet]
          : []
        : [{ root: mode === 'topic' ? { ...topic, c: [] } : topic, title: '' }]
  if (!sources?.length) return empty
  const rows: Entry[] = []
  const levels: Map<number, Map<number, Entry[]>>[] = []
  sources.forEach(({ root, title }, index) => {
    let branch = 0
    const totals = includeMetrics ? adTotals(root) : undefined
    const name = title && (mode === 'map' || mode === 'sheet') ? clean(title) : ''
    const header =
      mode === 'map' || mode === 'sheet'
        ? '【画布 ' + (index + 1) + (name ? ' · ' + shorten(name, 100) : '') + '】\n'
        : ''
    const summary = adSummary(root, totals)
    function visit(n: Topic, depth: number, parent?: Entry) {
      if (depth === 1) branch++
      const metrics = metricFields(n, totals)
      const row: Entry = {
        parent,
        shortName: !depth && name.length > 100,
        minLength: depth === 0 ? 160 : depth === 1 && root.c.length <= 100 ? 80 : 32,
        prefix: (depth ? '' : header + summary) + '  '.repeat(depth) + '- ',
        title: clean(n.t) || '（无标题）',
        suffix: metrics,
        fields: !!metrics || (!depth && !!summary),
      }
      rows.push(row)
      const level = (levels[depth] ??= new Map())
      let groups = level.get(index)
      if (!groups) {
        groups = new Map()
        level.set(index, groups)
      }
      const key = depth <= 1 ? 0 : branch
      const group = groups.get(key)
      if (group) group.push(row)
      else groups.set(key, [row])
      for (const child of n.c) visit(child, depth + 1, row)
    }
    visit(root, 0)
  })
  const order = levels.flatMap((level) =>
    roundRobin([...level.values()].map((groups) => roundRobin([...groups.values()]))),
  )
  const capacity = contextBudget - 1024
  // Keep full titles where feasible. Before dropping whole nodes, try compact
  // representations. No request is split into multiple paid calls.
  for (const limit of [Infinity, 512, 192, 96, 48, 32]) {
    let remaining = capacity
    for (const row of order) {
      row.line = undefined
      if (row.parent && !row.parent.line) continue
      const heading = shorten(row.title, Math.max(row.minLength, limit))
      const line = row.prefix + heading + row.suffix
      const cost = jsonBytes(line) + 2
      if (cost > remaining) continue
      row.line = line
      row.cut = row.shortName || heading !== row.title
      remaining -= cost
    }
    if (rows.every((r) => r.line)) break
  }
  const chosen = rows.filter((r) => r.line)
  const sent = chosen.length,
    total = rows.length
  const shortened = chosen.filter((r) => r.cut).length
  const sheets = chosen.filter((r) => !r.parent).length
  const partial = sent < total || shortened > 0
  const description =
    rangeNames[mode] +
    ' · ' +
    (mode === 'map' ? sheets + '/' + sources.length + ' 张画布 · ' : '') +
    sent +
    '/' +
    total +
    ' 个节点' +
    (mode === 'topic' ? '（仅此标题，不含子主题）' : '（含折叠分支，按缩进表示层级）')
  const omissions = [
    total > sent ? total - sent + ' 个节点未附带' : '',
    shortened ? shortened + ' 个标题已缩短' : '',
  ]
    .filter(Boolean)
    .join('，')
  const warning = partial
    ? '\n资料不完整，' + omissions + '。请先说明限制，仅概括所附内容，不得推断缺失部分。'
    : ''
  const text = description + warning + '\n' + chosen.map((r) => r.line).join('\n')
  return { text, sent, total, sheets, shortened, partial, metrics: chosen.some((r) => r.fields) }
}

// Detect a request *about this open map*. Ordinary questions about how to
// make a map still work in question-only mode.
export function scopeHint(question: string, mode: AIRange, branchIsRoot = false) {
  const q = question.replace(/\s+/g, '')
  const allPages =
    /(?:所有|全(?:部)?|每(?:一)?(?:个|张)?|跨|各(?:个)?|多张)(?:的)?画布|整份(?:思维导图|脑图|导图|文件)|全部工作表/.test(
      q,
    )
  const summary =
    /(?:总结|概括|梳理|分析|解读|提炼|归纳|提取|读懂|帮我看|看下|看一下|讲了|写了|主要内容|说了什么|读一下|读下|整理下)/.test(
      q,
    )
  const operating =
    /(?:怎么|如何|怎样|在哪|能否|能不能|教我).{0,8}(?:插入|更改|改变|导出|导入|添加|设置|制作|画|新建|创建|调整|放大|缩小|使用|操作|排版|修改|删除|拖动|保存|打开|下载|安装|复制|分享|折叠|展开|移动|粘贴|撤销|重命名|整理)/.test(
      q,
    ) || /快捷键|操作步骤/.test(q)
  if (operating && !summary) return ''
  if (
    /^(?:请问|教我|想知道)?(?:AI)?(?:如何|怎样|怎么)(?:用AI)?(?:分析|总结|解读)(?:我的|当前|这份)?(?:思维导图|脑图|导图)[？?。]*$/i.test(
      q,
    )
  )
    return ''
  const pointed =
    /(?:当前|这(?:一)?[份张个幅本]?|此|本|整[份张个幅本]?|全(?:部)?|我的|导入的?|打开的?|选中的?)(?:的)?(?:思维导图|脑图|导图|画布|图谱|图(?!片|表|像|书|标|层|文))/.test(
      q,
    )
  const specific =
    allPages ||
    pointed ||
    (summary &&
      (/(?:脑图|导图|画布)(?:里|中|内|上)/.test(q) ||
        /(?:导入|上传|加入|打开|附上).{0,15}(?:脑图|导图|画布)/.test(q))) ||
    /(?:总结|概括|梳理|分析|解读|归纳|提取|提炼|整理|看|读)(?:一下|下)?(?:思维导图|脑图|导图|画布)(?:的?(?:内容|要点|重点|思路|结构|主要内容))?[。？！?！~]*$/.test(
      q,
    ) ||
    /(?:导图|脑图|画布)(?:上|里|中)(?:面)?(?:有|写|说|讲|提到|包含|出现|主要|哪些|什么|做了)/.test(q) ||
    /\b(?:this|my|current|entire|whole)\s+(?:mind\s*map|map|canvas)\b/i.test(question)
  const node = /(?:当前|所选|选中|这[条个一]?|本|整[条个]?)(?:的)?(?:节点|分支|主题)(?![：:].)/.test(q)
  if (mode === 'none' && specific) return '未附带导图，请选「当前画布」或「整份导图」。'
  if (mode === 'none' && node) return '未附带节点，请选「当前主题」或「整个分支」。'
  if (allPages && mode !== 'map') return '问题涉及全部画布，请选择「整份导图」。'
  if (mode === 'topic' && specific) return '当前只附带一个标题。总结导图请选择「当前画布」或「整份导图」。'
  if (mode === 'topic' && summary && /分支/.test(q)) return '要包含下级主题，请选「整个分支」。'
  if (mode === 'branch' && !branchIsRoot && specific && summary)
    return '当前只附带所选分支。总结导图请选择「当前画布」或「整份导图」。'
  return ''
}
