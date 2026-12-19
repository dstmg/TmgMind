import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, evaluated, periods, samples } from './metrics.ts'
import { diagnostics, enrich, keywordGroups } from './commerce.ts'
const row = (t, date, spend, revenue, metrics = {}, product = {}) => ({
  t,
  id: t,
  c: [],
  metrics: { date, ...metrics },
  ad: { spend, revenue },
  product,
})
const root = (...c) => ({ t: '画布', id: 'root', c, ad: { target: 3 } })
test('公式只允许字段和算术，缺值和零分母不冒充零', () => {
  const a = row(
    '甲',
    undefined,
    300,
    1200,
    { clicks: 20, impressions: 100, formula: '点击/展现', label: '点击率', percent: true },
    { price: 79, cost: 40 },
  )
  assert.equal(evaluated(a), 0.2)
  assert.match(enrich(a).desc, /点击率 20.00%/)
  assert.equal(evaluate('（售价 - 成本） × 2', a), 78)
  assert.equal(evaluate('归因成交/花费', a), 4)
  for (const f of [
    '.',
    '0/0',
    '花费 / 0',
    '订单/访客',
    'alert(1)',
    '__proto__',
    '2**2',
    '2 2',
    '(-2',
    '0xff',
  ])
    assert.throws(() => evaluate(f, a))
})
test('两期用总成交除总花费，断档不补零，刷新历史不重复累计', () => {
  const a = row('甲', '2026-01-02', 300, 1200, {
    history: [
      { date: '2025-12-31', spend: 200, revenue: 300 },
      { date: '2026-01-02', spend: 1, revenue: 2 },
    ],
  })
  const b = row('乙', '2026-01-02', 100, 200)
  const s = samples(root(a, b))
  const p = periods(s, 'roas', 1)
  assert.equal(p.current.value, 3.5)
  assert.equal(p.previous.value, 1.5)
  assert.equal(p.current.rows.length, 2)
  const w = periods(s, 'roas', 7)
  assert.equal(w.current.value, 1700 / 600)
  assert.equal(w.current.values.at(-2), null)
  assert.equal(w.previous.value, undefined)
  assert.equal(w.current.present, 2)
  assert.equal(
    periods(samples(root(a, row('丙', '2026-01-02', 100, undefined))), 'roas', 7).current.value,
    undefined,
  )
})
test('推广诊断遵循已设置的目标，不把未设目标的计划当作亏损', () => {
  const a = row('甲', undefined, 300, 1200),
    b = row('乙', undefined, 100, 200),
    c = row('丙', undefined, 100, undefined)
  const report = diagnostics(root(a, b, c))
  assert.equal(report.issues.length, 2)
  assert.equal(report.good, 1)
  assert.equal(diagnostics(b).issues.length, 0)
  assert.equal(keywordGroups('不漏水')[0].key, '需求词')
})
test('刷新后的历史汇总不与同日子明细重复相加', () => {
  const p = root(
    row('甲', '2026-01-02', 100, 500, { history: [{ date: '2025-12-31', spend: 50, revenue: 35 }] }),
  )
  p.metrics = { history: [{ date: '2025-12-31', spend: 50, revenue: 35 }] }
  assert.equal(periods(samples(p), 'spend', 7).current.value, 150)
  assert.equal(periods(samples(p), 'revenue', 7).current.value, 535)
})
