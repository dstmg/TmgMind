import { all, uid, type Pair } from './data.ts'
import type { Sample, Topic } from './layout.ts'
export type Clip = { origin: string; branches: Topic[]; links: Pair[]; cut: boolean; plain: string }
export function topLevel(root: Topic, chosen: Set<string>) {
  const result: Topic[] = []
  function collect(n: Topic) {
    if (chosen.has(n.id)) result.push(n)
    else n.c.forEach(collect)
  }
  collect(root)
  return result
}

export function duplicate(clip: Clip, samePage: boolean, existing: Set<string>) {
  const branches = structuredClone(clip.branches)
  const items = branches.flatMap(all)
  const retain = clip.cut && items.every((n) => !existing.has(n.id))
  const ids = new Map(items.map((n) => [n.id, retain ? n.id : uid()]))
  const links: Pair[] = []
  for (const [a, b, style] of clip.links) {
    const start = ids.get(a) ?? (retain && samePage && existing.has(a) ? a : null)
    const end = ids.get(b) ?? (retain && samePage && existing.has(b) ? b : null)
    if (start && end) links.push(style ? [start, end, { ...style }] : [start, end])
  }
  for (const branch of branches) {
    delete branch.float
    delete branch.summary
    delete branch.summaryRange
  }
  for (const n of items) {
    n.id = ids.get(n.id)!
    if (n.jump && ids.has(n.jump)) n.jump = ids.get(n.jump)
    if (n.boundaries)
      n.boundaries = n.boundaries
        .map((b) => ({ ...b, ids: b.ids.flatMap((i) => ids.get(i) || []) }))
        .filter((b) => b.ids.length)
  }
  return { branches, links, items }
}

const key = (n: Topic) => (n.product?.sku ? 'S' + n.product.sku : 'T' + n.t.trim())
function facts(n: Topic) {
  const { metrics: m, product: p, ad } = n
  return {
    price: p?.price,
    sales: p?.sales,
    spend: ad?.spend,
    revenue: ad?.revenue,
    paid: m?.paid,
    orders: m?.orders,
    clicks: m?.clicks,
    visitors: m?.visitors,
    impressions: m?.impressions,
  }
}
function dated(n: Topic) {
  return !!n.metrics?.date
}
function record(n: Topic): Sample {
  const data = facts(n)
  return { date: n.metrics!.date!, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v != null)) }
}
function measured(n: Topic) {
  return Object.values(facts(n)).some((v) => Number.isFinite(v)) || n.product?.cost != null
}
function refreshOne(old: Topic, incoming: Topic) {
  const n = { ...old }
  const p = incoming.product
  if (p) {
    n.product = { ...old.product }
    for (const k of ['price', 'sales', 'cost', 'pack', 'shipping', 'promo', 'fee'] as const)
      if (p[k] != null) n.product[k] = p[k]
    if (!n.product.imageUrl && p.imageUrl) n.product.imageUrl = p.imageUrl
  }
  const newDay = dated(incoming) && incoming.metrics?.date !== old.metrics?.date
  const target = incoming.ad?.target ?? old.ad?.target
  if (incoming.ad && (incoming.ad.spend != null || incoming.ad.revenue != null)) {
    // 金额按同一行成对更新，缺项不能沿用上期数据。
    n.ad = { ...incoming.ad, target }
  } else if (newDay) {
    // 只有投产目标不代表当日有成交。旧金额仅归入原日期的历史记录。
    n.ad = target == null ? undefined : { target }
  } else if (incoming.ad?.target != null) {
    n.ad = { ...old.ad, target }
  }
  if (incoming.metrics || old.metrics) {
    const m = { ...old.metrics }
    if (newDay) {
      const rows = new Map((m.history || []).map((s) => [s.date, s]))
      if (dated(old)) rows.set(old.metrics!.date!, record(old))
      rows.delete(incoming.metrics!.date!)
      m.history = Array.from(rows.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-30)
      for (const k of ['clicks', 'impressions', 'orders', 'visitors', 'paid'] as const) delete m[k]
      if (n.product && p?.sales == null) n.product = { ...n.product, sales: undefined }
    }
    for (const k of ['date', 'clicks', 'impressions', 'orders', 'visitors', 'paid'] as const)
      if (incoming.metrics?.[k] != null) Object.assign(m, { [k]: incoming.metrics[k] })
    n.metrics = m
  }
  return n
}
export function planRefresh(root: Topic, items: Topic[], name: string) {
  const original = all(root).filter((n) => measured(n) || !!n.product?.sku)
  const index = new Map<string, Topic[]>()
  for (const n of original) {
    const k = key(n)
    if (!index.has(k)) index.set(k, [])
    index.get(k)!.push(n)
  }
  const changes = new Map<string, Topic>()
  const used = new Set<string>()
  let ambiguous = 0,
    missing = 0,
    stale = 0,
    count = 0
  for (const i of items.flatMap(all).filter(measured)) {
    count++
    const group = index.get(key(i)) || []
    const candidates = group.filter(
      (n) =>
        !['platform', 'shop'].some((k) => {
          const f = k as 'platform' | 'shop'
          return i.product?.[f] && n.product?.[f] && i.product[f] !== n.product[f]
        }),
    )
    if (!candidates.length) {
      missing++
      continue
    }
    const datedMatches = candidates.filter((n) => i.metrics?.date && i.metrics.date === n.metrics?.date)
    const match =
      datedMatches.length === 1 ? datedMatches[0] : candidates.length === 1 ? candidates[0] : undefined
    if (!match) {
      ambiguous++
      continue
    }
    if (match.metrics?.date && (!i.metrics?.date || i.metrics.date < match.metrics.date)) {
      stale++
      continue
    }
    if (used.has(match.id)) {
      if (changes.delete(match.id)) ambiguous++
      ambiguous++
      continue
    }
    used.add(match.id)
    changes.set(match.id, refreshOne(match, i))
  }
  function rebuild(n: Topic): Topic {
    const x = { ...(changes.get(n.id) || n), c: n.c.map(rebuild) }
    // 导入器按日建分支。跨日刷新后，只有确认为日期的分组标题才跟随改动。
    const dateTitle = n.t.match(/^(\d{4})[-./年]?(\d{1,2})[-./月]?(\d{1,2})日?$/)
    if (dateTitle && !n.runs?.length && n.c.length) {
      const oldDate = dateTitle[1] + '-' + dateTitle[2].padStart(2, '0') + '-' + dateTitle[3].padStart(2, '0')
      const before = all(n).flatMap((c) => c.metrics?.date || [])
      if (before.length && before.every((d) => d === oldDate)) {
        const now = [...new Set(all(x).flatMap((c) => c.metrics?.date || []))].sort()
        if (now.length && (now.length > 1 || now[0] !== oldDate))
          x.t = now.length > 1 ? now[0] + ' 至 ' + now[now.length - 1] : now[0]
      }
    }
    return x
  }
  return { root: rebuild(root), name, count, ambiguous, missing, stale, changes: changes.size }
}
export type RefreshPlan = ReturnType<typeof planRefresh>
