import { layout, layouts } from './layout.ts'
import { seed, topic } from './data.ts'
import assert from 'node:assert/strict'
const examples = [0, 1, 2, 3, -1].map((i) => seed(i).root)
const long = seed(0).root
long.c[0].t = '大促承接页主推单品的首屏内容准备与设计排期'
long.c[1].c[1].t = '主推款成本、促销券、各销售渠道到手价与单件毛利测算'
long.c[3].c[0].c.push(topic('产品词 + 属性词'), topic('使用场景'))
long.c.push(topic('首周复盘', [topic('成交与退款')]))
examples.push(long)
const results = []
for (const [i, n] of examples.entries())
  for (const [k, name] of layouts.entries()) {
    const { nodes } = layout(n, k, 49, 30)
    for (const a of nodes)
      for (const b of nodes)
        if (a !== b && Math.abs(a.x - b.x) * 2 < a.w + b.w - 0.1 && Math.abs(a.y - b.y) * 2 < a.h + b.h - 0.1)
          results.push({ i, name, a: a.topic.t, b: b.topic.t })
    assert(nodes.every((n) => Number.isFinite(n.x + n.y)))
  }
console.log(
  'Checked',
  examples.length * layouts.length,
  'layouts. Conflicts:',
  results.length,
  results.slice(0, 8),
)
assert.equal(results.length, 0)
const parent = seed().root
for (const k of layouts.keys()) {
  parent.c[0].layout = k
  const parts = layout(parent, 1)
  assert.equal(parts.nodes.length, 17)
  for (const a of parts.nodes) {
    for (const b of parts.nodes)
      if (a !== b)
        assert(
          Math.abs(a.x - b.x) * 2 >= a.w + b.w - 0.1 || Math.abs(a.y - b.y) * 2 >= a.h + b.h - 0.1,
          'Mixed layout ' + k,
        )
  }
}
console.log('39 local layout choices under a balanced map passed')
