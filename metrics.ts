import type { Topic } from './layout'

export type Metrics = NonNullable<Topic['metrics']>
const fields = {
  展现: (n: Topic) => n.metrics?.impressions,
  点击: (n: Topic) => n.metrics?.clicks,
  访客: (n: Topic) => n.metrics?.visitors,
  订单: (n: Topic) => n.metrics?.orders,
  支付金额: (n: Topic) => n.metrics?.paid,
  花费: (n: Topic) => n.ad?.spend,
  归因成交: (n: Topic) => n.ad?.revenue,
  售价: (n: Topic) => n.product?.price,
  成本: (n: Topic) => n.product?.cost,
  销量: (n: Topic) => n.product?.sales,
  包装费: (n: Topic) => n.product?.pack,
  运费: (n: Topic) => n.product?.shipping,
  单件推广费: (n: Topic) => n.product?.promo,
  平台费率: (n: Topic) => (n.product?.fee == null ? undefined : n.product.fee / 100),
}
export const variables = Object.keys(fields) as (keyof typeof fields)[]
export function fieldValue(n: Topic, k: keyof typeof fields) {
  return fields[k](n)
}
export function evaluate(expression: string, n: Topic) {
  if (!expression.trim() || expression.length > 160) throw Error('请填写 1 至 160 字的公式')
  const s = expression.replaceAll('（', '(').replaceAll('）', ')').replaceAll('×', '*').replaceAll('÷', '/')
  // The vocabulary is closed. There is no JS evaluation, property access or function call.
  const tokens = s.match(/(?:\d+\.?\d*|\.\d+)|[\u4e00-\u9fff]+|\S/g) || []
  let i = 0
  let missing = ''
  function atom(): number {
    const t = tokens[i++]
    if (t === '-' || t === '+') return t === '-' ? -atom() : atom()
    if (t === '(') {
      const val = sum()
      if (tokens[i++] !== ')') throw Error('请补全括号')
      return val
    }
    if (!t) throw Error('公式末尾缺少数值或字段')
    if (Object.prototype.hasOwnProperty.call(fields, t)) {
      const value = fieldValue(n, t as keyof typeof fields)
      if (value == null) {
        missing ||= t
        return NaN
      }
      return value
    }
    if (/^(?:\d+\.?\d*|\.\d+)$/.test(t)) return Number(t)
    throw Error('不支持「' + t + '」')
  }
  function term() {
    let v = atom()
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++],
        x = atom()
      if (op === '/' && x === 0) throw Error('分母为零，无法计算')
      v = op === '/' ? v / x : v * x
    }
    return v
  }
  function sum() {
    let v = term()
    while (tokens[i] === '+' || tokens[i] === '-') {
      const op = tokens[i++],
        x = term()
      v = op === '+' ? v + x : v - x
    }
    return v
  }
  const v = sum()
  if (i !== tokens.length) throw Error('请检查运算符和括号')
  if (missing) throw Error('缺少「' + missing + '」')
  if (!Number.isFinite(v) || Math.abs(v) > Number.MAX_SAFE_INTEGER) throw Error('结果超出计算范围')
  return v
}
export function evaluated(n: Topic) {
  try {
    if (n.metrics?.formula) return evaluate(n.metrics.formula, n)
  } catch {}
}
export function formulaText(value: number | undefined, percent = false) {
  return value == null ? '未计算' : (percent ? value * 100 : value).toFixed(2) + (percent ? '%' : '')
}
export const trendFields = {
  roas: '投产比',
  spend: '推广花费',
  revenue: '归因成交',
  paid: '支付金额',
  ctr: '点击率',
  clicks: '点击',
  impressions: '展现',
  orders: '订单',
  sales: '销量',
  price: '平均单价',
}
export type Trend = keyof typeof trendFields
type Sample = NonNullable<Metrics['history']>[number] & { node: Topic }
export function validDate(s?: string): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const time = Date.parse(s + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === s
}
export function samples(root: Topic) {
  const out: Sample[] = []
  function walk(n: Topic): { current: boolean; dates: Set<string> } {
    let children = false
    const dates = new Set<string>()
    for (const c of n.c) {
      const child = walk(c)
      children ||= child.current
      for (const d of child.dates) dates.add(d)
    }
    const m = n.metrics
    const date = m?.date
    const ad = n.ad
    const hasAd = ad?.revenue != null || ad?.spend != null
    if (validDate(date)) {
      const exclude = children || dates.has(date)
      if (hasAd) dates.add(date)
      out.push({
        node: n,
        date,
        paid: m?.paid,
        impressions: m?.impressions,
        orders: m?.orders,
        clicks: m?.clicks,
        visitors: m?.visitors,
        spend: exclude ? undefined : ad?.spend,
        revenue: exclude ? undefined : ad?.revenue,
        price: n.product?.price,
        sales: n.product?.sales,
      })
    }
    const seen = new Set([date])
    for (const h of m?.history || []) {
      if (!validDate(h.date) || seen.has(h.date)) continue
      seen.add(h.date)
      // A previous aggregate must not be counted again beside its dated child records.
      const entry = { ...h, node: n }
      if (dates.has(h.date)) {
        delete entry.spend
        delete entry.revenue
      }
      if (h.spend != null || h.revenue != null) dates.add(h.date)
      out.push(entry)
    }
    return { current: children || hasAd, dates }
  }
  walk(root)
  return out
}
export function relevant(r: Sample, k: Trend) {
  if (k === 'roas') return r.spend != null || r.revenue != null
  if (k === 'ctr') return r.impressions != null || r.clicks != null
  return r[k] != null
}
// 对非负十进制金额先移小数点，再按分取整。直接乘 100 会把 10.075 算成 1007.499…。
export function cents(value: number) {
  const scaled = value * 100
  if (Number.isInteger(scaled)) return scaled
  const [base, exponent = '0'] = String(value).split('e')
  return Math.round(Number(base + 'e' + (Number(exponent) + 2)))
}
function aggregate(rows: Sample[], key: Trend) {
  if (!rows.length) return
  if (key === 'roas' || key === 'ctr') {
    let numerator = 0,
      denominator = 0
    for (const r of rows) {
      const a = key === 'roas' ? r.spend : r.impressions,
        b = key === 'roas' ? r.revenue : r.clicks
      if (a == null || b == null) return
      numerator += key === 'roas' ? cents(b) : b
      denominator += key === 'roas' ? cents(a) : a
    }
    if (denominator > 0) return numerator / denominator
    return
  }
  const money = ['price', 'paid', 'spend', 'revenue'].includes(key)
  let total = 0
  for (const r of rows) {
    const v = r[key]
    if (v == null) return
    total += money ? cents(v) : v
  }
  return total / (money ? 100 : 1) / (key === 'price' ? rows.length : 1)
}
function day(base: string, offset: number) {
  return new Date(Date.parse(base + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10)
}
export function periods(data: Sample[], key: Trend, length: 1 | 7 | 30, end?: string) {
  const byDate = new Map<string, Sample[]>()
  for (const row of data) {
    if (!relevant(row, key)) continue
    const group = byDate.get(row.date) || []
    group.push(row)
    byDate.set(row.date, group)
  }
  const dates = [...byDate.keys()].sort()
  const last = end && byDate.has(end) ? end : dates.at(-1)
  function period(until?: string) {
    const labels = until ? Array.from({ length }, (_, i) => day(until, i + 1 - length)) : []
    const groups = labels.map((d) => byDate.get(d) || [])
    const rows = groups.flat()
    return {
      labels,
      groups,
      rows,
      present: groups.filter((a) => a.length).length,
      values: groups.map((g) => aggregate(g, key) ?? null),
      value: aggregate(rows, key),
    }
  }
  const previous = last
    ? length === 1
      ? dates.filter((v) => v < last).at(-1)
      : day(last, -length)
    : undefined
  return { current: period(last), previous: period(previous), dates }
}
