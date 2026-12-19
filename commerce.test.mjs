import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  adTotals,
  amount,
  enrich,
  keywordGroups,
  makeGuide,
  money,
  profit,
  ratio,
  snapshot,
} from './commerce.ts'
import { all, clean, seed, topic } from './data.ts'
import { layout } from './layout.ts'

test('单件利润、保本价与保本投产比单独计入推广费，没有成本时不误算', () => {
  const p = { price: 100, cost: 40, pack: 2, shipping: 3, promo: 10, fee: 5 }
  assert.deepEqual(profit(p), { value: 40, margin: 40, floor: 57.9, roas: 2, allowance: 50 })
  assert.equal(profit({ ...p, promo: 50 }).value, 0)
  assert.equal(profit({ ...p, promo: 55 }).value, -5)
  assert.equal(profit({ ...p, promo: 55 }).roas, 2)
  assert.equal(profit({ ...p, price: 0 }).margin, undefined)
  assert.equal(profit({ ...p, price: 0 }).roas, undefined)
  assert.equal(profit({ ...p, cost: undefined }), undefined)
  assert.equal(profit({ ...p, fee: 100 }), undefined)
  assert.equal(profit({ price: 0.3, cost: 0.1, pack: 0.2 }).value, 0)
  assert.equal(profit({ price: 5, cost: 0 }).margin, 100)
  assert.equal(money(1234.5), '¥1,234.50')
  assert.equal(money(-12), '-¥12.00')
  assert.equal(money(0), '¥0.00')
  assert.equal(ratio(3.5), '3.50')
  assert.equal(amount('0'), 0)
  assert.equal(amount(''), undefined)
  assert.throws(() => amount('-1'))
  assert.throws(() => amount('Infinity'))
})

const ad = (spend, revenue, target) => ({ ...topic('明细'), ad: { spend, revenue, target } })
test('投产比按合计重算，父级原金额不重复计入，向下传递目标并保留手动配色', () => {
  const a = ad(300, 1200),
    b = ad(100, 200),
    root = { ...ad(400, 1400, 3), c: [a, b], desc: '本周', note: '原备注' }
  const ads = adTotals(root)
  const total = ads.get(root.id)
  assert.equal(total.spend, 400)
  assert.equal(total.revenue, 1400)
  assert.equal(total.roas, 3.5)
  assert.equal(total.excluded, 1)
  assert.equal(ads.get(b.id).target, 3)
  const view = enrich(root)
  assert.equal(root.desc, '本周')
  assert.equal(view.note, root.note)
  assert.match(view.desc, /本周\n花费 ¥400.00 · 成交 ¥1,400.00\n投产比 3.50 \/ 目标 3.00/)
  assert.notEqual(view.c[0].fill, view.c[1].fill)
  assert.equal(a.fill, undefined)
  b.fill = '#eeeeee'
  assert.equal(enrich(root).c[1].fill, b.fill)
})
test('只有所有有金额的分支共用一个目标时才上推，缺失、零和冲突明确区分', () => {
  const a = ad(300, 1200, 3),
    b = ad(100, 200, 3),
    root = topic('推广', [topic('流量', [a]), b, topic('备注')])
  const total = () => adTotals(root).get(root.id)
  assert.equal(total().target, 3)
  b.ad.target = 4
  assert.equal(total().target, undefined)
  b.ad.target = undefined
  assert.equal(total().target, undefined)
  b.ad.revenue = undefined
  assert.equal(total().missing, 1)
  assert.equal(total().spend, 300)
  assert.equal(total().roas, undefined)
  b.ad.revenue = 0
  assert.equal(total().roas, 3)
  a.ad.spend = 0
  b.ad.spend = 0
  assert.equal(total().roas, undefined)
  assert.equal(total().missing, 0)
})
test('关键词规则、指定分类与组内去重', () => {
  const groups = keywordGroups('保温杯，保温杯\n通勤杯\n属性词：防漏,便携\n人群词\t学生')
  assert.deepEqual(
    groups.map((g) => g.key),
    ['核心词', '场景词', '属性词', '人群词'],
  )
  assert.deepEqual(groups[0].items, ['保温杯'])
  assert.deepEqual(groups[2].items, ['防漏', '便携'])
  assert.equal(keywordGroups('通勤杯', '长尾词')[0].key, '长尾词')
  assert.throws(() => makeGuide('keywords', { terms: '' }))
})
test('SKU 组合、商品计算与静态竞品对照不重复转化为商品', () => {
  const sku = makeGuide('sku', {
    a: '蓝，白，蓝',
    b: '500 mL,300 mL',
    prefix: 'TT',
    price: '99.9',
    cost: '50',
  })
  const items = all(sku).filter((n) => n.product)
  assert.equal(items.length, 4)
  assert.deepEqual(
    items.map((n) => n.product.sku),
    ['TT-001', 'TT-002', 'TT-003', 'TT-004'],
  )
  assert.match(enrich(items[0]).desc, /单件利润 ¥49.90/)
  const table = snapshot(items)
  assert.equal(table.layout, 27)
  assert.equal(table.c.length, 4)
  assert.ok(!all(table).some((n) => n.product))
  assert.throws(() => snapshot([items[0]]))
  assert.throws(() => makeGuide('sku', { a: Array.from({ length: 201 }, (_, i) => i).join(',') }))
})
test('节日任务日期跨年，客服、主图和复盘向导可操作，六种分支均通过持久化和绘制', () => {
  const event = makeGuide('event', { date: '2027-01-01', owner: '小张' })
  assert.deepEqual(
    event.c.map((n) => n.c[0].due),
    ['2026-12-25', '2026-12-29', '2027-01-01', '2027-01-02'],
  )
  assert.equal(event.c[0].c[0].owner, '小张')
  const service = makeGuide('service', {
    question: '尺寸多少 | 加标尺 | 看退货率\n怎么清洗 | 拍视频 | 看追问率',
  })
  assert.equal(service.c[0].c[0].c[0].t, '加标尺')
  assert.equal(service.c[1].c[1].c[0].t, '看追问率')
  const creative = makeGuide('creative', { question: '漏水吗', b: '通勤场景' })
  const review = makeGuide('review', { change: '退货增加', action: '核对退货原因' })
  const sku = makeGuide('sku', { a: '蓝，白', b: '300毫升，500毫升', price: '80' })
  const keywords = makeGuide('keywords', { terms: '保温杯\n通勤杯\n大容量' })
  const docs = [event, service, creative, review, sku, keywords]
  for (const doc of docs) {
    const data = clean(JSON.parse(JSON.stringify({ ...seed(), root: doc })))
    const view = enrich(data.root)
    assert.equal(all(view).length, all(doc).length)
    assert.equal(layout(view, 0).nodes.length, all(doc).length)
    if (doc !== sku && doc !== keywords) assert(all(view).some((n) => n.task === false))
  }
})
