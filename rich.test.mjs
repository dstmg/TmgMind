import assert from 'node:assert/strict'
import { cleanRuns, applyStyle, remapRuns, pieces } from './rich.ts'
import { layout, layouts } from './layout.ts'

const red = '#D83A50',
  t = '销量增长 👨‍👩‍👧‍👧\n趋势 e\u0301'
const first = applyStyle(undefined, t, 0, 4, { ink: red })
const mixed = applyStyle(first, t, 2, 5, { bold: true })
assert.deepEqual(mixed, [
  { start: 0, end: 2, ink: red },
  { start: 2, end: 4, ink: red, bold: true },
  { start: 4, end: 5, bold: true },
])
assert.deepEqual(applyStyle(mixed, t, 1, 5, null), [{ start: 0, end: 1, ink: red }])
assert.deepEqual(applyStyle(mixed, t, 2, 5, { bold: undefined }), first)
assert.equal(
  pieces(mixed, t.length)
    .map((p) => t.slice(p.start, p.end))
    .join(''),
  t,
)
assert.deepEqual(cleanRuns([{ start: 6, end: 8, size: 26 }], t), [
  { start: 5, end: t.indexOf('\n'), size: 26 },
])
assert.deepEqual(cleanRuns([{ start: t.length - 1, end: 999, size: 36 }], t), [
  { start: t.length - 2, end: t.length, size: 36 },
])
assert.equal(
  cleanRuns([{ start: 0, end: 2, size: 3, ink: 'url(https://example.org)', bold: 1 }, null, {}, 'abc'], t),
  undefined,
)
assert.deepEqual(
  cleanRuns(
    [
      { start: 0, end: 3, italic: false },
      { start: 2, end: 5, italic: false },
    ],
    t,
  ),
  [{ start: 0, end: 5, italic: false }],
)
assert.deepEqual(remapRuns(first, t, '+ ' + t), [{ start: 2, end: 6, ink: red }])
assert.deepEqual(remapRuns(first, t, t.replace('量', '售额')), [{ start: 0, end: 5, ink: red }])
assert.deepEqual(remapRuns(first, t, t.slice(2)), [{ start: 0, end: 2, ink: red }])
assert.deepEqual(remapRuns([{ start: 1, end: 2, bold: true }], '哈哈', '哈哈哈', [0, 0]), [
  { start: 2, end: 3, bold: true },
])
assert.equal(remapRuns(first, t, ''), undefined)
const sample = {
  id: 'r',
  t: '推广',
  c: [{ id: 'a', t, runs: applyStyle(mixed, t, 2, 4, { size: 36 }), c: [], width: 72, tag: '样例' }],
  number: true,
}
const g = layout(sample, 0)
const node = g.nodes[1]
assert.equal(node.lines.join(''), '1. ' + t.replace('\n', ''))
assert.equal(
  node.rich.lines
    .flatMap((l) => l.parts)
    .filter((p) => p.run?.size === 36)
    .map((p) => p.text)
    .join(''),
  '增长',
)
assert(node.h > node.lines.length * 17 * 1.45 + 21 + 18)
assert(node.w >= 106)
const vertical = layout({ ...sample.c[0], vertical: true }, 1).nodes[0]
assert(vertical.lines.includes('👨‍👩‍👧‍👧'))
assert(vertical.lines.includes('e\u0301'))
for (const k of layouts.keys()) {
  const example = layout(sample, k)
  assert.equal(example.nodes.length, 2)
  assert(example.nodes.every((n) => Number.isFinite(n.x + n.y + n.h + n.w)))
}
const meta = layout({ ...sample, product: { sku: '12' }, url: 'https://example.org/' + 'x'.repeat(200) }, 0)
assert(meta.nodes[0].caption.includes('↗ 商品链接'))
console.log(
  'Rich text: marks, invalid input, UTF-16, edits, numbering, sizing, vertical emoji, all layouts and short product links passed',
)

if (process.argv.includes('--browser')) {
  const { readFileSync } = await import('node:fs')
  const { chromium } = await import('playwright-core')
  const { build } = await import('esbuild')
  const result = await build({
    stdin: {
      loader: 'tsx',
      resolveDir: process.cwd(),
      contents: [
        "import {createRoot} from 'react-dom/client'",
        "import {useState} from 'react'",
        "import {RichEditor} from './RichEditor'",
        "import {layout} from './layout'",
        "import {RenderNode} from './views'",
        "import {seed,clean} from './data'",
        "import {exportMap,importMap} from './xmind'",
        'function Demo(){',
        ' const [doc,save]=useState(seed(-1)),[editing,edit]=useState(true)',
        ' window.value=doc.root',
        " window.readback=async xml=>(await importMap(new File([exportMap(doc,xml)],'test.xmind'))).root",
        ' const n=layout(doc.root,1).nodes[0]',
        " return <><svg width={700} height={600}><g transform='translate(350 280)'><RenderNode n={n} doc={doc} active={false} scale={1}/></g></svg>",
        " <button id='start' onClick={()=>edit(true)}>编辑</button>",
        ' {editing&&<RichEditor node={doc.root} depth={0} top={120} left={200} onClose={v=>{if(v)save(clean({...doc,root:{...doc.root,...v}}));edit(false)}}/>}</>',
        '}',
        "createRoot(document.getElementById('root')).render(<Demo/>)",
      ].join('\n'),
    },
    write: false,
    bundle: true,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const p = await browser.newPage({ viewport: { width: 780, height: 600 } })
    p.setDefaultTimeout(4000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('https://local.test/**', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!DOCTYPE html><meta charset=utf-8><div id="root" style="position:relative;height:590px"></div>',
      }),
    )
    await p.goto('https://local.test/')
    for (const f of ['style.css', 'rich.css']) await p.addStyleTag({ content: readFileSync(f, 'utf8') })
    await p.addScriptTag({ content: result.outputFiles[0].text })
    const input = p.locator('textarea.edit')
    await input.fill('成交增量')
    await input.press('Shift+Enter')
    await p.keyboard.insertText('转化率')
    assert.equal(await input.inputValue(), '成交增量\n转化率')
    await input.press('Control+Home')
    await input.press('Shift+ArrowRight')
    await input.press('Shift+ArrowRight')
    await p.getByRole('button', { name: '加粗' }).click()
    await p.getByRole('button', { name: '斜体' }).click()
    await input.press('Control+u')
    await p.getByTitle('选区字号').selectOption('32')
    await p.getByTitle('选区颜色 ' + red).click()
    await p.locator('.rich-preview').waitFor()
    await input.press('Control+z')
    await input.press('Control+y')
    await input.press('Enter')
    await input.waitFor({ state: 'hidden' })
    const data = await p.evaluate(() => window.value)
    assert.equal(data.t, '成交增量\n转化率')
    assert.deepEqual(data.runs, [
      { start: 0, end: 2, italic: true, underline: true, bold: false, size: 32, ink: red },
    ])
    assert.equal(await p.locator('tspan[fill="' + red + '"]').textContent(), '成交')
    const within = await p.evaluate(() => {
      const title = document.querySelector('[data-node] text').getBoundingClientRect()
      const node = document.querySelector('[data-node] .halo').getBoundingClientRect()
      return (
        title.left >= node.left &&
        title.right <= node.right &&
        title.top >= node.top &&
        title.bottom <= node.bottom
      )
    })
    assert(within)
    for (const legacy of [true, false])
      assert.deepEqual((await p.evaluate((old) => window.readback(old), legacy)).runs, data.runs)
    await p.locator('#start').click()
    await input.fill('取消编辑')
    await input.press('Escape')
    assert.equal(await p.evaluate(() => window.value.t), data.t)
    await p.locator('#start').click()
    await p.getByTitle('清除选区格式').click()
    await p.mouse.click(10, 10)
    await input.waitFor({ state: 'hidden' })
    assert.equal(await p.evaluate(() => window.value.runs), undefined)
    assert.deepEqual(errors, [])
    console.log(
      'Rich text browser: selection, toolbar, Enter, Shift+Enter, undo, cancel, blur, SVG and XMind XML/JSON readback passed',
    )
  } finally {
    await browser.close()
  }
}
