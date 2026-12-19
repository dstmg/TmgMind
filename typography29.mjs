import assert from 'node:assert/strict'
import { layout, layouts, nodeWeight, supportsOffsets, path } from './layout.ts'
import { topic } from './data.ts'

function get(root, kind, id) {
  return layout(root, kind).nodes.find((n) => n.topic.id === id)
}
const leaf = topic('同层级')
const branch = topic('本月', [leaf])
const free = { ...topic('自由主题'), float: { x: 520, y: 330 } }
const summary = { ...topic('结论'), summary: '结论' }
const root = { ...topic('月报', [branch, free, summary]), number: true }
for (const i of layouts.keys()) {
  branch.layout = i
  const blocks = layout(root, 1).nodes
  for (const n of blocks) {
    assert.equal(n.font, [22, 17, 15][n.d], 'Incorrect text level in ' + layouts[i])
    assert.equal(nodeWeight(n.topic, n.d), n.d < 2 ? 700 : 400)
  }
  assert.equal(blocks.find((n) => n.topic === leaf).prefix, '1.1. ')
  assert.equal(!!blocks.find((n) => n.topic === leaf).canOffset, supportsOffsets(i))
}
leaf.size = 32
assert.equal(get(root, 1, leaf.id).font, 32)
delete leaf.size
delete branch.layout
const before = layout(root, 1)
root.offset = free.offset = branch.offset = { x: 31, y: -14 }
leaf.offset = { x: 7, y: 8 }
const next = layout(root, 1)
for (const [n, dx, dy] of [
  [root, 0, 0],
  [free, 0, 0],
  [branch, 31, -14],
  [leaf, 38, -6],
]) {
  const a = before.nodes.find((b) => b.topic === n),
    b = next.nodes.find((b) => b.topic === n)
  assert.deepEqual([b.x - a.x, b.y - a.y], [dx, dy])
}
for (const kind of layouts.keys()) {
  const auto = get({ ...root, c: [{ ...branch, offset: undefined }] }, kind, branch.id)
  const positioned = get(root, kind, branch.id)
  assert.equal(positioned.x - auto.x, supportsOffsets(kind) ? 31 : 0)
}
const grid = { ...topic('矩阵', [topic('图块')]), layout: 26 }
for (const [kind, axis] of [
  [1, 'x'],
  [7, 'y'],
]) {
  const tip = { ...topic('明细'), offset: { x: 14, y: 8 } }
  const target = topic('次月', [tip]),
    fixed = topic('首月')
  const months = topic('月度', [fixed, target])
  const prior = get(months, kind, target.id)[axis]
  const tipOffset = tip.offset[axis]
  const spacing = get(months, kind, tip.id)[axis] - prior - tipOffset
  const stable = get(months, kind, fixed.id)[axis]
  target.offset = axis === 'x' ? { x: -prior * 2, y: 230 } : { x: 300, y: -prior * 2 }
  assert.equal(get(months, kind, target.id)[axis], -prior)
  assert.equal(get(months, kind, tip.id)[axis], -prior - spacing + tipOffset)
  assert.equal(get(months, kind, fixed.id)[axis], stable)
  const manual = { ...target, layout: kind === 1 ? 3 : 6 }
  const explicit = { ...months, c: [fixed, manual] }
  assert.ok(get(explicit, kind, tip.id)[axis] < get(explicit, kind, target.id)[axis])
}
const outer = topic('普通主题', [grid])
const nested = topic('嵌套排版', [outer])
const a = layout(nested, 1)
outer.offset = { x: 13, y: 21 }
const b = layout(nested, 1)
assert.ok(a.marks.length)
assert.equal(b.marks[0].x, (a.marks[0].x || 0) + 13)
assert.equal(b.marks[0].y, (a.marks[0].y || 0) + 21)
const first = get(root, 1, root.id)
const moved = get(root, 1, branch.id)
const above = { ...moved, x: first.x, y: first.y - 200 }
assert.ok(
  path(first, above, 'curveH', '曲线').startsWith('M' + first.x + ',' + (first.y - first.h / 2) + ' '),
)
const left = { ...moved, x: first.x - 400, y: first.y - 200 }
assert.ok(path(first, left, 'org', '曲线').endsWith('H' + (left.x + left.w / 2)))

function noOverlap(root, kind) {
  const graph = layout(root, kind, 36, 16)
  for (const [i, a] of graph.nodes.entries()) {
    for (const b of graph.nodes.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) * 2 >= a.w + b.w || Math.abs(a.y - b.y) * 2 >= a.h + b.h, layouts[kind])
    }
  }
}
const tall = { ...topic('图文卡片', [topic('子项')]), width: 240, desc: '多行指标\n'.repeat(10) }
const fish = topic('因果分析', [
  tall,
  { ...tall, ...topic('配图分支', [topic('明细')]), pic: 'placeholder', ratio: 0.6 },
])
for (const kind of [16, 17]) noOverlap(fish, kind)
const timeline = topic(
  '活动排期',
  [0, 3, 6, 5, 6].map((layout, i) => ({
    ...topic('第 ' + (i + 1) + ' 天', [{ ...topic('详情'), width: 248, desc: '指标\n'.repeat(7) }]),
    layout,
  })),
)
noOverlap(timeline, 8)

const card = {
  ...topic('本周成交 ¥12,345.67 元'),
  size: 15,
  width: 120,
  desc: '测试 ¥9,876.54 元 · 环比 +10.26%',
}
for (const runs of [undefined, [{ start: 5, end: 8, ink: '#123456' }]]) {
  const n = layout({ ...card, runs }, 0).nodes[0]
  assert.ok(n.lines.includes('¥12,345.67 元'))
  assert.ok(n.caption.some((s) => s.includes('¥9,876.54 元')))
  assert.ok(n.caption.some((s) => s.includes('+10.26%')))
  assert.equal(n.lines.join(''), card.t)
  assert.equal(n.caption.join(''), card.desc)
}
const orphan = layout({ ...topic('一二三四五六'), size: 15, width: 75 }, 0).nodes[0]
assert.deepEqual(orphan.lines, ['一二三四', '五六'])
const combining = layout({ ...topic('👩‍💻e\u0301\r\n好'), vertical: true }, 1).nodes[0]
assert.deepEqual(combining.lines, ['👩‍💻', 'e\u0301', '好'])
const long = topic('1234567890'.repeat(1000))
assert.equal(layout({ ...long, width: 40 }, 0).nodes[0].lines.join(''), long.t)
console.log('Typography: nested layout levels, numbering, branch offsets, graphemes and currency passed')

if (process.argv.includes('--browser')) {
  const { chromium } = await import('playwright-core')
  const { build } = await import('esbuild')
  const { readFileSync } = await import('node:fs')
  const result = await build({
    stdin: {
      loader: 'tsx',
      resolveDir: process.cwd(),
      contents: [
        "import { createRoot } from 'react-dom/client'",
        "import { layout } from './layout'",
        "import { seed, topic } from './data'",
        "import { RenderNode } from './views'",
        "import { RichEditor } from './RichEditor'",
        'const root = seed(-1)',
        "root.root.c = [undefined,'宋体'].map((font,i)=>({...topic('商品 A'+i),font,width:250,note:'测试',desc:'花费 ¥2,500.00 · 成交 ¥15,000.00',runs:[{start:0,end:1,ink:'#155566'}]}))",
        'const nodes = layout(root.root, 0).nodes',
        "createRoot(document.getElementById('root')).render(<><svg className='drawing' width={720} height={320}><g transform='translate(160 160)'>{nodes.map(n=><RenderNode key={n.topic.id} n={n} doc={root} active={false} scale={1}/>)}</g></svg><RichEditor node={root.root.c[1]} depth={1} top={470} left={140} onClose={()=>{}}/></>)",
      ].join('\n'),
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const p = await browser.newPage({ viewport: { width: 900, height: 680 } })
    p.setDefaultTimeout(3800)
    await p.route('https://local.test/**', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<!DOCTYPE html><meta charset=utf-8><div id="root" style="position:relative;height:660px"></div>',
      }),
    )
    await p.goto('https://local.test/')
    for (const f of ['style.css', 'rich.css']) await p.addStyleTag({ content: readFileSync(f, 'utf8') })
    await p.addScriptTag({ content: result.outputFiles[0].text })
    await p.locator('.rich-preview').waitFor()
    const info = await p.evaluate(() => {
      const style = (el) => {
        const s = getComputedStyle(el)
        return [s.fontFamily, s.fontSize, s.fontWeight]
      }
      const svg = document.querySelector('svg.drawing')
      const clone = new DOMParser().parseFromString(
        new XMLSerializer().serializeToString(svg),
        'image/svg+xml',
      )
      clone.querySelectorAll('.fold,.halo,.guide').forEach((el) => el.remove())
      const cards = [...svg.querySelectorAll('[data-node]')].slice(1).map((n) => {
        const head = n.querySelector('g > text:has(tspan)')
        const detail = n.querySelector(':scope > text')
        const a = head.getBoundingClientRect(),
          b = detail.getBoundingClientRect()
        return {
          head: style(head),
          detail: style(detail),
          delta: Math.abs(a.left + a.right - b.left - b.right) / 2,
          captionWidth: b.width,
        }
      })
      return {
        cards,
        input: style(document.querySelector('.edit')),
        preview: style(document.querySelector('.rich-preview span')),
        inline: [...clone.querySelectorAll('[data-node] text')].every((t) => !!t.style.fontFamily),
      }
    })
    assert.ok(info.inline)
    for (const c of info.cards) {
      assert.equal(c.head[0], c.detail[0])
      assert.deepEqual(c.head.slice(1), ['17px', '700'])
      assert.deepEqual(c.detail.slice(1), ['13px', '400'])
      assert.ok(c.captionWidth <= 250 && c.delta < 2)
    }
    assert.notEqual(info.cards[0].head[0], info.cards[1].head[0])
    assert.deepEqual(info.cards[1].head, info.input)
    assert.deepEqual(info.input, info.preview)
    console.log('Typography browser: heading, caption, input, preview and standalone SVG passed')
  } finally {
    await browser.close()
  }
}
