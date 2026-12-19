import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readSource, rowsToTopics, suggest } from './import25.ts'
import { planRefresh } from './workflow28.ts'
import { adTotals, money, profit } from './commerce.ts'
import { periods, samples } from './metrics.ts'

const item = (date, ad, fields = {}) => ({
  id: 'product',
  c: [],
  t: '模拟商品',
  product: { sku: '001' },
  ad,
  metrics: { date, ...fields },
})
const original = item('2026-01-01', { spend: 100, revenue: 500, target: 3 })

test('整表查询区间保留为表头信息，不把区间金额当单日明细', async () => {
  const source = await readSource(
    '查询条件,2026-01-01 至 2026-01-07\n商品ID,花费,归因成交额\n001,10,500\n002,15,300',
  )
  assert.equal(source.headerAt, 1)
  assert.equal(source.lines[0][1], '2026-01-01 至 2026-01-07')
  const topics = rowsToTopics(source.rows, suggest(source.headers))
  const root = { t: '报表', id: 'root', c: topics }
  assert.equal(topics.length, 2)
  assert.equal(adTotals(root).get('root').revenue, 800)
  assert.equal(samples(root).length, 0)
})

test('商品明细缺日期时不沿用上一行日期，刷新跳过缺日期行', async () => {
  const source = await readSource(
    '查询条件,模拟报表\n日期,商品ID,花费,归因成交额\n2026-01-02,002,20,120\n,001,30,100\n2026-01-03,003,15,90',
  )
  const topics = rowsToTopics(source.rows, suggest(source.headers))
  const plan = planRefresh(original, topics, '测试')
  assert.equal(plan.changes, 0)
  assert.equal(plan.stale, 1)
  assert.equal(plan.missing, 2)
  assert.deepEqual(plan.root, original)
  assert.equal(topics[1].t, '日期缺失')
  assert.equal(topics[1].c[0].ad.spend, 30)
  assert.equal(periods(samples({ t: '', id: 'root', c: topics }), 'spend', 7).current.value, 35)
})

test('刷新时只有目标和新点击量，不能复制昨日金额到今天', () => {
  const next = item('2026-01-02', { target: 4 }, { clicks: 20 })
  const { root } = planRefresh(original, [next], '测试')
  assert.deepEqual(root.ad, { target: 4 })
  assert.equal(root.metrics.clicks, 20)
  assert.equal(root.metrics.history[0].spend, 100)
  assert.equal(root.metrics.history[0].revenue, 500)
  assert.equal(periods(samples(root), 'revenue', 7).current.value, 500)
  assert.equal(periods(samples(root), 'spend', 7).current.value, 100)
  assert.deepEqual(original.ad, { spend: 100, revenue: 500, target: 3 })
})

test('同日可更新目标，跨日保留旧目标，零金额与缺失分开', () => {
  const refresh = (date, ad) => planRefresh(original, [item(date, ad, { clicks: 1 })], '测试').root
  assert.deepEqual(refresh('2026-01-01', { target: 4 }).ad, { spend: 100, revenue: 500, target: 4 })
  assert.deepEqual(refresh('2026-01-02', undefined).ad, { target: 3 })
  assert.deepEqual(refresh('2026-01-02', { spend: 0, revenue: 0 }).ad, { spend: 0, revenue: 0, target: 3 })
  const unpaired = refresh('2026-01-02', { spend: 10 })
  assert.equal(unpaired.ad.revenue, undefined)
  assert.equal(adTotals(unpaired).get(unpaired.id).missing, 1)
})

test('金额按行四舍五入到分，推广汇总、趋势与利润试算一致', () => {
  const row = item('2026-01-01', { spend: 10.075, revenue: 20.15 })
  assert.equal(money(row.ad.spend), '¥10.08')
  assert.equal(adTotals(row).get(row.id).spend, 10.08)
  assert.equal(periods(samples(row), 'spend', 1).current.value, 10.08)
  assert.equal(periods(samples(row), 'roas', 1).current.value, 2015 / 1008)
  assert.equal(profit({ price: 20.15, cost: 10.075 }).value, 10.07)
  assert.equal(profit({ price: 10.075, cost: 1e-7 }).value, 10.08)
  assert.equal(profit({ price: 10.0749, cost: 0 }).value, 10.07)
})
