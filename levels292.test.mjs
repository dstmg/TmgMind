import assert from 'node:assert/strict'
import { test } from 'node:test'
import { all, clean, seed, topic } from './data.ts'
import { layout, layouts } from './layout.ts'
import { setMapLevel } from './levels292.ts'

function checkNodes(root, k, expected) {
  const { nodes, edges, marks } = layout(root, k)
  const actual = nodes.map((n) => n.topic)
  assert.deepEqual(
    actual.map((n) => n.id).sort(),
    expected.map((n) => n.id).sort(),
    layouts[k] + ' — ' + actual.map((n) => n.t).join(', '),
  )
  const visible = new Set(expected)
  // Rendering restores the original topic including its children. The folded
  // node still needs the "+" control after hidden descendants are filtered.
  for (const n of nodes) {
    assert(visible.has(n.topic))
    assert([n.x, n.y, n.w, n.h].every(Number.isFinite))
  }
  for (const { a, b } of edges) assert(visible.has(a.topic) && visible.has(b.topic))
  for (const m of marks) assert(!/NaN|Infinity/.test(m.p))
}

test('全部 39 种布局和局部分支从中心到三级、全部展开可来回切换', () => {
  assert.equal(layouts.length, 39)
  for (const k of layouts.keys()) {
    const leaf = topic('主图')
    const item = topic('通勤杯', [leaf])
    const plan = topic('上新', [item])
    const channel = topic('搜索', [plan])
    const second = topic('推荐')
    const root = topic('推广', [channel, second])
    const before = structuredClone(root)
    const levels = [[root], [channel, second], [plan], [item], [leaf]]
    for (const mode of [k, 1]) {
      if (mode === 1) channel.layout = k
      for (const depth of [0, 2, 1, 3, 0, 'all']) {
        setMapLevel(root, depth)
        checkNodes(root, mode, levels.slice(0, depth === 'all' ? levels.length : depth + 1).flat())
      }
    }
    delete channel.layout
    assert.deepEqual(root, before)
  }
})

test('折叠隐藏自由主题和概要，展开保留原位置、分组、任务和关联线', () => {
  const group = topic('商品', [topic('明细')])
  const floating = { ...topic('自由主题', [topic('待办')]), float: { x: 800, y: -120 } }
  const summary = { ...topic('核对', [topic('补充')]), summary: '概要', summaryRange: '(0, 0)' }
  const nested = { ...topic('分支下的自由主题'), float: { x: -580, y: 230 } }
  const root = topic('计划', [group, floating, summary])
  group.c.push(nested)
  group.offset = { x: 24, y: 10 }
  root.boundaries = [{ title: '框', ids: [group.id] }]
  floating.c[0].task = false
  const doc = { ...seed(), root, links: [[group.id, floating.id, { title: '依据' }]] }
  const original = structuredClone(doc)
  for (const k of layouts.keys()) {
    setMapLevel(root, 0)
    checkNodes(root, k, [root])
    root.fold = false
    checkNodes(root, k, [root, group, floating, summary])
    setMapLevel(root, 1)
    checkNodes(root, k, [root, group, floating, summary])
    setMapLevel(root, 'all')
    checkNodes(root, k, all(root))
    assert.deepEqual(doc, original)
  }
})

test('单个中心主题、96 层和 6500 节点重开后仍可全部展开', () => {
  const doc = seed(-1)
  const root = doc.root
  root.fold = true
  setMapLevel(root, 0)
  assert(!root.fold)
  let tail = root
  for (let i = 1; i <= 96; i++) {
    const child = topic('层级 ' + i)
    tail.c.push(child)
    tail = child
  }
  for (let i = 97; i < 6500; i++) root.c.push(topic('商品 ' + i))
  setMapLevel(root, 0)
  const restored = clean(JSON.parse(JSON.stringify(doc))).root
  assert(restored.fold && restored.c[0].c[0].fold)
  assert.equal(layout(restored, 1).nodes.length, 1)
  setMapLevel(restored, 'all')
  const nodes = all(restored)
  assert.equal(nodes.length, 6500)
  assert(nodes.every((n) => !n.fold))
  assert(nodes.some((n) => n.id === tail.id))
})
