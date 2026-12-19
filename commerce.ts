import type { Topic } from './layout'
import { cents as cent, evaluated, formulaText } from './metrics.ts'

export type Product = NonNullable<Topic['product']>
export type Ad = NonNullable<Topic['ad']>

const valid = (v?: number): v is number => v != null && Number.isFinite(v) && v >= 0
const currency = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const money = (v?: number) => (v == null ? '—' : (v < 0 ? '-¥' : '¥') + currency.format(Math.abs(v)))
export const ratio = (v?: number) => (v == null ? '未计算' : v.toFixed(2))

// 价格、成本和推广费均按单件处理；费率输入 5 表示成交价的 5%。
export function profit(p: Product) {
  const { price, cost, pack = 0, shipping = 0, promo = 0, fee = 0 } = p
  if (!valid(price) || !valid(cost) || ![pack, shipping, promo, fee].every(valid) || fee >= 100) return
  const sale = cent(price),
    base = cent(cost) + cent(pack) + cent(shipping),
    spending = cent(promo)
  const net = 1 - fee / 100
  const headroom = sale - Math.round((sale * fee) / 100) - base
  const profitCents = headroom - spending
  return {
    value: profitCents / 100,
    margin: sale ? (profitCents / sale) * 100 : undefined,
    // 以分为最小单位向上取整，避免建议价亏损。
    floor: Math.ceil((base + spending) / net - 1e-7) / 100,
    roas: headroom > 0 ? sale / headroom : undefined,
    allowance: headroom / 100,
  }
}

export type AdTotal = {
  spend: number
  revenue: number
  target?: number
  roas?: number
  count: number
  missing: number
  excluded: number
  children: boolean
}
export function adTotals(root: Topic) {
  const out = new Map<string, AdTotal>()
  function collect(node: Topic, inherited?: number): AdTotal | undefined {
    const ad = node.ad,
      target = ad?.target ?? inherited
    const total: AdTotal = {
      spend: 0,
      revenue: 0,
      target,
      count: 0,
      missing: 0,
      excluded: 0,
      children: false,
    }
    let spend = 0,
      revenue = 0
    let shared: number | undefined
    for (const c of node.c) {
      const branch = collect(c, target)
      if (!branch || !(branch.count + branch.missing)) continue
      if (!total.children) shared = branch.target
      else if (shared !== branch.target) shared = undefined
      total.children = true
      total.count += branch.count
      total.missing += branch.missing
      total.excluded += branch.excluded
      spend += cent(branch.spend)
      revenue += cent(branch.revenue)
    }
    const own = ad && (ad.spend != null || ad.revenue != null)
    // 优先采用最深层明细。父层有旧汇总的情况不再叠加。
    if (own && total.children) total.excluded++
    else if (own) {
      if (valid(ad.spend) && valid(ad.revenue)) {
        spend = cent(ad.spend)
        revenue = cent(ad.revenue)
        total.count++
      } else total.missing++
    }
    if (!total.children && !own && ad?.target == null) return
    if (total.target == null && total.children) total.target = shared
    total.spend = spend / 100
    total.revenue = revenue / 100
    if (!total.missing && spend > 0) total.roas = revenue / spend
    out.set(node.id, total)
    return total
  }
  collect(root)
  return out
}
const brief = (v?: string, max = 14) => (v && v.length > max ? v.slice(0, max) + '…' : v)
export function enrich(root: Topic): Topic {
  const totals = adTotals(root)
  // Only the presentation tree is decorated; persisted topics remain editable.
  function decorate(source: Topic): Topic {
    const n = { ...source, c: source.c.map(decorate) }
    const p = n.product,
      ad = totals.get(n.id),
      lines: string[] = []
    let warning: boolean | undefined
    if (p) {
      lines.push(
        [brief(p.shop || p.platform), p.price != null && money(p.price), p.sales != null && '销量 ' + p.sales]
          .filter(Boolean)
          .join(' · '),
      )
      if (p.point) lines.push(brief(p.point, 18)!)
      const metrics = profit(p)
      if (metrics) {
        warning = metrics.value < 0
        lines.push(
          '单件利润 ' +
            money(metrics.value) +
            (metrics.margin == null ? '' : '  /  ' + metrics.margin.toFixed(2) + '%'),
        )
      } else if (p.sku && !p.point) lines.push('编号 ' + brief(p.sku, 15))
    }
    if (ad) {
      const paired = ad.count > 0
      if (paired)
        lines.push((ad.missing ? '已配对 ' : '') + '花费 ' + money(ad.spend) + ' · 成交 ' + money(ad.revenue))
      if (paired || ad.missing) {
        const summary = ad.missing ? '缺 ' + ad.missing + ' 条数据' : ''
        lines.push(
          '投产比 ' +
            ratio(ad.roas) +
            (summary ? ' · ' + summary : ad.target != null ? ' / 目标 ' + ratio(ad.target) : ''),
        )
      } else if (ad.target != null) lines.push('目标投产比 ' + ratio(ad.target))
      if (ad.roas != null && ad.target != null) warning = !!warning || ad.roas < ad.target
    }
    const m = n.metrics
    if (m?.formula) lines.push(brief(m.label || '自定义', 16) + ' ' + formulaText(evaluated(n), m.percent))
    if (m?.paid != null) lines.push('支付 ' + money(m.paid))
    if (!lines.some(Boolean) && m) {
      const context = [
        m.clicks != null && '点击 ' + m.clicks,
        m.impressions != null && '展现 ' + m.impressions,
        m.orders != null && '订单 ' + m.orders,
        m.visitors != null && '访客 ' + m.visitors,
      ].filter(Boolean)
      if (context.length) lines.push(context.slice(0, 2).join(' · '))
    }
    if (lines.length) n.desc = [n.desc, ...lines].filter(Boolean).join('\n')
    if (warning != null && !n.fill && !n.ink) {
      n.fill = warning ? '#FFF1E0' : '#E2F7F0'
      n.ink = warning ? '#994A0C' : '#076A56'
    }
    return n
  }
  return decorate(root)
}

type Fields = Record<string, string>
export function amount(s?: string) {
  if (!s?.trim()) return undefined
  const n = Number(s)
  if (!valid(n) || n > 1e10) throw Error('请输入 0 至 100 亿之间的数值')
  return n
}
const node = (t: string, c: Topic[] = [], extra: Partial<Topic> = {}): Topic => ({
  id: crypto.randomUUID(),
  t,
  c,
  ...extra,
})
const cleanLines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
const unique = (s: string) => [
  ...new Set(
    s
      .split(/[，,、；;\n]/)
      .map((v) => v.trim())
      .filter(Boolean),
  ),
]
export const kinds = ['核心词', '属性词', '人群词', '场景词', '长尾词', '需求词']
function guess(word: string) {
  if (/学生|儿童|宝宝|宝妈|男女|男士|女士|上班族|新手|孕妇|老人|青少年|中老年|婴幼儿/.test(word))
    return kinds[2]
  if (/户外|通勤|旅行|家用|送礼|办公室|健身|露营|车载|宿舍|婚礼|运动|出差|跑步|厨房/.test(word))
    return kinds[3]
  if (
    /不漏水|不掉色|不沾|防烫|无异味|耐摔|易清洗|便携出行|免安装|抗菌|除味|除螨|降噪|省电|不粘锅|久站不累|显瘦|防滑|收纳|长效保温|快速充电|不磨脚/.test(
      word,
    )
  )
    return kinds[5]
  if (word.length >= 8) return kinds[4]
  if (
    /\d|加厚|薄款|纯棉|防水|防漏|轻便|大容量|小容量|不锈钢|可折叠|加绒|无糖|速干|真皮|静音|蓝色|白色/.test(
      word,
    )
  )
    return kinds[1]
  return kinds[0]
}
export function keywordGroups(text: string, defaultKind = '') {
  const groups = new Map<string, Set<string>>()
  for (const line of cleanLines(text)) {
    const match = line.match(/^([^:：\t]{1,30})[:：\t](.+)/)
    for (const term of unique(match?.[2] || line)) {
      const k = match?.[1].trim() || defaultKind || guess(term)
      if (!groups.has(k)) groups.set(k, new Set())
      groups.get(k)!.add(term)
    }
  }
  return [...groups.entries()].map(([key, items]) => ({ key, items: [...items] }))
}
function dueOffset(s: string | undefined, days: number) {
  if (!s) return
  const date = new Date(s + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime())) throw Error('请检查日期')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
export type Guide = 'keywords' | 'sku' | 'creative' | 'service' | 'event' | 'review'
export const guideTitle: Record<Guide, string> = {
  keywords: '关键词树',
  sku: 'SKU 规划',
  creative: '主图策划',
  service: '客服洞察',
  event: '大促作战',
  review: '运营复盘',
}
export function makeGuide(tool: Guide, fields: Fields) {
  const f = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()]))
  const name = f.name || guideTitle[tool]
  const task = (title: string, days = 0) =>
    node(title, [], { task: false, owner: f.owner || undefined, due: dueOffset(f.date, days) })
  const need = (v: string, what: string) => {
    if (!v) throw Error('请填写' + what)
    return v
  }
  const lines = (s: string) => cleanLines(s).map((v) => node(v))
  const jobs = (s: string, days = 0) => cleanLines(s).map((v) => task(v, days))
  switch (tool) {
    case 'keywords': {
      const groups = keywordGroups(f.terms || '', f.kind)
      if (!groups.length) throw Error('请先填写关键词')
      if (groups.reduce((n, g) => n + g.items.length, 0) > 1500) throw Error('每次请整理 1500 个词以内')
      return node(
        name,
        groups.map((g) =>
          node(
            g.key,
            g.items.map((t) => node(t)),
            { tag: g.items.length + ' 个词' },
          ),
        ),
      )
    }
    case 'sku': {
      const first = unique(f.a || ''),
        second = unique(f.b || '')
      if (!first.length) throw Error('请填写第一组规格')
      if (first.length * Math.max(1, second.length) > 200) throw Error('组合超过 200 种，请拆分规格')
      const price = amount(f.price),
        cost = amount(f.cost)
      let i = 0
      const sku = (label: string) =>
        node(label, [], {
          product: { sku: (f.prefix || 'SKU') + '-' + String(++i).padStart(3, '0'), price, cost },
        })
      return node(
        name,
        first.map((a) =>
          second.length
            ? node(
                a,
                second.map((b) => sku(a + ' · ' + b)),
              )
            : sku(a),
        ),
      )
    }
    case 'event': {
      return node(name, [
        node('筹备期', jobs(f.pre || '确认活动到手价与库存\n检查报名条件', -7)),
        node('预热期', jobs(f.warm || '上线预热素材\n检查优惠券生效时间', -3)),
        node('活动日', jobs(f.live || '检查下单链路\n跟进库存与客服反馈')),
        node('复盘期', jobs(f.after || '核对成交和退款\n记录下次改进项', 1)),
      ])
    }
    case 'creative':
      return node(name, [
        node('买家顾虑', lines(need(f.question, '买家顾虑'))),
        node('卖点证据', jobs(f.proof || '核对实拍与规格，确认文案有依据')),
        node('主图对照', [task('A · ' + (f.a || '保留原图作对照')), task('B · ' + need(f.b, '新主图方向'))]),
        node('验证结果', jobs(f.verify || '对比同来源、同时长下的点击率与支付转化率')),
      ])
    case 'service': {
      const questions = cleanLines(need(f.question, '买家问题'))
      if (questions.length > 100) throw Error('每次请整理 100 条问题以内')
      return node(
        name,
        questions.map((raw) => {
          const parts = raw.split(/[|\t]/).map((s) => s.trim())
          return node(parts[0] || raw, [
            node('优化动作', jobs(parts[1] || f.action || '核对买家顾虑，补充详情页或客服答复')),
            node('效果验证', jobs(parts[2] || f.verify || '对比改动前后每百访客的相关咨询数')),
          ])
        }),
      )
    }
    case 'review':
      return node(name, [
        node('观察到的变化', lines(need(f.change, '异常指标或变化'))),
        node('原因假设', lines(f.reason || '待核对数据口径与流量来源')),
        node('改进动作', jobs(need(f.action, '改进动作'))),
        node('复核指标', jobs(f.verify || '按相同口径对比改动前后结果')),
      ])
  }
}
export function snapshot(items: Topic[]) {
  if (items.length < 2 || items.length > 50) throw Error('请选择 2 到 50 件商品生成对照')
  return node(
    '竞品对照',
    items.map((t) => {
      const p = t.product!
      const info = [p.platform, p.shop, p.sku].filter(Boolean).join(' · ')
      const rows = [info, '到手价 ' + money(p.price) + '  /  销量 ' + (p.sales ?? '—'), p.point].filter(
        Boolean,
      ) as string[]
      return node(
        t.t,
        rows.map((label) => node(label)),
        { url: t.url, note: t.note },
      )
    }),
    { layout: 27, note: '这是生成时的静态副本。需要当前数据时打开电商工具里的竞品对照。' },
  )
}
export function diagnostics(root: Topic, scope: Topic = root) {
  const totals = adTotals(root)
  const issues: { node: Topic; name: string; problem: string; action: string; detail: string }[] = []
  const groups = ['达到目标', '低于目标', '待补数据', '其他计划', '单件亏损']

  const details: { node: Topic; name: string; group: string; detail: string }[] = []
  let good = 0
  function visit(n: Topic, path: string) {
    const name = (path ? path + ' / ' + n.t : n.t).slice(-120)
    const ad = totals.get(n.id)
    if (ad && !ad.children && (ad.count || ad.missing)) {
      const detail =
        '花费 ' +
        money(n.ad?.spend) +
        ' · 归因成交 ' +
        money(n.ad?.revenue) +
        ' · 投产比 ' +
        ratio(ad.roas) +
        (ad.target != null ? ' · 目标 ' + ratio(ad.target) : '')
      let group = groups[3],
        problem = '',
        action = ''
      if (ad.missing) {
        group = groups[2]
        problem = '金额不完整'
        action = '补齐花费和归因成交额'
      } else if (!ad.spend) {
        group = groups[2]
        problem = '花费为零'
        action = '核对免费流量和归因范围'
      } else if (ad.target != null && ad.roas != null && ad.roas >= ad.target) {
        group = groups[0]
        good++
      } else if (ad.revenue === 0) {
        group = groups[1]
        problem = '有花费无成交'
        action = '排查转化链路与归因周期'
      } else if (ad.target != null && ad.roas != null && ad.roas < ad.target) {
        group = groups[1]
        problem = '投产低于目标'
        action = '对照目标复查关键词与出价'
      }
      if (problem) issues.push({ node: n, name, problem, action, detail })
      details.push({ node: n, name, group, detail })
    }
    const result = n.product && profit(n.product)
    if (result && result.value < 0) {
      const detail = '单件试算 ' + money(result.value) + ' · 成本口径见利润试算'
      details.push({ node: n, name, group: groups[4], detail })
      issues.push({ node: n, name, problem: '单件亏损', action: '复核成本并检查到手价', detail })
    }
    n.c.forEach((c) => visit(c, name))
  }
  visit(scope, '')
  function generate() {
    const branches = groups
      .map((group) => {
        const subset = details.filter((r) => r.group === group)
        return node(
          (group === groups[1] ? '投产待查' : group) + ' · ' + subset.length,
          subset.slice(0, 30).map((t) => node(t.name, [], { desc: t.detail })),
        )
      })
      .filter((b) => b.c.length)
    if (issues.length)
      branches.push(
        node(
          '优化待办',
          issues
            .slice(0, 30)
            .map((r) => node(r.action + ' · ' + r.name, [], { task: false, note: r.detail, tag: r.problem })),
        ),
      )
    return node('推广诊断 · ' + scope.t.slice(0, 36), branches, {
      note: '生成时的静态分析。每组最多列 30 项，金额不重复计入推广汇总。',
    })
  }
  return { total: totals.get(scope.id), good, details, issues, generate }
}
