import { seed, topic } from './data.ts'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
page.setDefaultTimeout(5000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const keys = page.keyboard
const mouse = page.mouse
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const node = (id) => page.locator('[data-node="' + id + '"]')
const selected = async () =>
  page
    .locator('[data-node] .halo[opacity="1"]')
    .evaluateAll((a) => a.map((el) => el.parentElement.dataset.node).sort())
const scene = () => page.locator('[data-scene]').getAttribute('transform')
const center = async (loc) => {
  const b = await loc.boundingBox()
  return [b.x + b.width / 2, b.y + b.height / 2]
}
async function box(...ids) {
  const boxes = await Promise.all(ids.map((id) => node(id).locator('.halo').boundingBox()))
  const start = [Math.min(...boxes.map((b) => b.x)) - 5, Math.min(...boxes.map((b) => b.y)) - 5]
  const end = [
    Math.max(...boxes.map((b) => b.x + b.width)) + 5,
    Math.max(...boxes.map((b) => b.y + b.height)) + 5,
  ]
  assert(
    await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y)
      return el?.closest('.drawing') != null && !el.closest('[data-node]')
    }, start),
    'start on blank canvas',
  )
  return [start, end]
}
async function drag([from, to], button = 'left', cancel = false) {
  await mouse.move(...from)
  await mouse.down({ button })
  await mouse.move(...to, { steps: 5 })
  if (cancel) await keys.press('Escape')
  await mouse.up({ button })
}
const ready = async () => {
  await page.waitForSelector('[data-node]')
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))),
  )
}
try {
  await page.goto(pathToFileURL('dist/index.html').href)
  await ready()
  const doc = await page.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
  const root = doc.root.id
  const [a, b, c] = doc.root.c[0].c.map((n) => n.id)
  const parent = doc.root.c[0].id
  const initial = await scene()
  assert.equal(await button('框选').getAttribute('aria-pressed'), 'true')
  const pair = await box(a, b)
  await drag(pair)
  assert.deepEqual(await selected(), [a, b].sort())
  assert.equal(await scene(), initial)
  await keys.down('Control')
  await drag(await box(c))
  await keys.up('Control')
  assert.deepEqual(await selected(), [a, b, c].sort())
  await node(a).click({ modifiers: ['Control'] })
  assert.deepEqual(await selected(), [b, c].sort())
  await drag(pair, 'left', true)
  assert.deepEqual(await selected(), [b, c].sort())
  assert.equal(await page.locator('.box25').count(), 0)
  const blank = pair[0]
  const onNode = await center(node(a).locator('.halo'))
  for (const start of [blank, onNode]) {
    const end = [start[0] + 28, start[1] + 20]
    await drag([start, end], 'right', true)
    assert.equal(await scene(), initial)
    await drag([start, end], 'right')
    assert.notEqual(await scene(), initial)
    assert.equal(await page.locator('.canvas .float').count(), 0)
    assert.deepEqual(await selected(), [b, c].sort())
    await keys.press('Control+0')
  }
  await node(a).click({ button: 'right' })
  await page.locator('.canvas .float').getByText('就此主题问 AI').waitFor()
  await keys.press('Escape')
  await mouse.click(...blank, { button: 'right' })
  await page.locator('.canvas .float').getByText('自由主题', { exact: true }).waitFor()
  await page.locator('.canvas .float').getByText('全选节点', { exact: true }).click()
  assert.equal((await selected()).length, 17)
  await keys.press('Escape')
  await keys.down('Space')
  await drag([onNode, [onNode[0] + 40, onNode[1] + 20]])
  await keys.up('Space')
  assert.notEqual(await scene(), initial)
  assert.equal(await page.locator('.ghost').count(), 0)
  await keys.press('Control+0')
  await node(parent).click()
  await keys.press('F4')
  assert.equal(await node(a).count(), 0)
  await keys.press('Control+a')
  assert.equal((await selected()).length, await page.locator('[data-node]').count())
  assert.match(await page.locator('.right').innerText(), /已选 17 个/)
  await keys.press('Escape')
  await node(parent).click()
  await keys.press('F4')
  await node(parent).dblclick()
  await page.locator('.rich-editor .edit').waitFor()
  await keys.press('Control+a')
  assert.equal(
    await page.locator('.rich-editor .edit').evaluate((el) => el.selectionEnd - el.selectionStart),
    doc.root.c[0].t.length,
  )
  assert.deepEqual(await selected(), [parent])
  await keys.press('Escape')
  await node(parent).click({ button: 'right' })
  await page.locator('.canvas .float').getByText('备注', { exact: true }).first().click()
  const note = page.locator('.dialog textarea')
  await note.fill('这个输入框应独立全选')
  await note.press('Control+a')
  assert(await note.evaluate((el) => el.selectionEnd - el.selectionStart === el.value.length))
  assert.deepEqual(await selected(), [parent])
  await keys.press('Escape')
  await node(parent).click({ button: 'right' })
  await page.locator('.canvas .float').getByText('聚焦此分支', { exact: true }).click()
  await keys.press('Control+a')
  assert.deepEqual(await selected(), [parent, a, b, c].sort())
  await keys.press('Escape')
  await button('平移').click()
  await page.reload()
  await ready()
  assert.equal(await button('平移').getAttribute('aria-pressed'), 'true')
  const original = await scene()
  const bounds = await box(a, b)
  await drag(bounds)
  assert.notEqual(await scene(), original)
  assert.deepEqual(await selected(), [])
  await keys.press('Control+0')
  await keys.down('Shift')
  await drag(await box(a, b))
  await keys.up('Shift')
  assert.deepEqual(await selected(), [a, b].sort())
  await button('框选').click()
  assert.deepEqual(await selected(), [a, b].sort())
  await page.reload()
  await ready()
  assert.equal(await button('框选').getAttribute('aria-pressed'), 'true')
  await mouse.move(...(await box(a))[0])
  const beforeWheel = await scene()
  await mouse.wheel(0, 70)
  await page.waitForFunction(
    (before) => document.querySelector('[data-scene]').getAttribute('transform') !== before,
    beforeWheel,
  )
  await drag(await box(a, b))
  assert.deepEqual(await selected(), [a, b].sort())
  for (const width of [1050, 1366, 1920]) {
    await page.setViewportSize({ width, height: 760 })
    await ready()
    const zoom = await page.locator('.zoom').boundingBox()
    const canvas = await page.locator('.canvas').boundingBox()
    assert(zoom.x >= canvas.x && zoom.x + zoom.width <= canvas.x + canvas.width)
    assert(await page.locator('.zoom').evaluate((el) => el.scrollWidth <= el.clientWidth))
  }
  assert.equal(await node(root).count(), 1)
  // A release may cover more distance than the final pointermove delivered by WebView.
  const scenePoint = () =>
    page.locator('[data-scene]').evaluate((g) => {
      const m = g.getScreenCTM()
      return [m.e, m.f]
    })
  const before = await scenePoint()
  await mouse.move(...blank)
  await mouse.down({ button: 'right' })
  await mouse.move(blank[0] + 12, blank[1] + 8)
  await page.locator('.drawing').dispatchEvent('pointerup', {
    pointerId: 1,
    isPrimary: true,
    pointerType: 'mouse',
    button: 2,
    buttons: 0,
    clientX: blank[0] + 43,
    clientY: blank[1] + 21,
  })
  await mouse.up({ button: 'right' })
  const after = await scenePoint()
  assert(Math.abs(after[0] - before[0] - 43) < 1.2 && Math.abs(after[1] - before[1] - 21) < 1.2)
  await keys.press('Control+0')
  await button('平移').click()
  await keys.press('Control+a')
  assert.equal((await selected()).length, 17)
  await keys.press('Escape')
  assert.equal(await button('平移').getAttribute('aria-pressed'), 'true')
  await button('框选').click()
  // Drag previews copy topics while adjusting offsets. The group must follow the branch.
  doc.k = 0
  doc.root.c[0].fill = '#123456'
  doc.root.boundaries = [{ ids: [parent], title: '推广组' }]
  await page.locator('input[accept*=xmind]').setInputFiles({
    name: 'mock.tmg.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  })
  const boundary = page.locator('[data-boundary] rect').first()
  await boundary.waitFor()
  await ready()
  const first = await boundary.boundingBox()
  const pt = await center(node(parent).locator('.halo'))
  await mouse.move(...pt)
  await mouse.down()
  await mouse.move(pt[0] + 26, pt[1] + 18, { steps: 4 })
  await page.locator('.moving29').first().waitFor()
  const moved = await boundary.boundingBox()
  assert(moved && Math.abs(moved.x - first.x - 26) < 1.2 && Math.abs(moved.y - first.y - 18) < 1.2)
  await keys.press('Escape')
  await mouse.up()
  assert.deepEqual(await boundary.boundingBox(), first)
  await button('平移').click()
  await node(parent).click({ button: 'right' })
  await page.locator('.canvas .float').getByText('格式刷', { exact: true }).click()
  await page.getByText('单击目标节点应用样式 · 取消').waitFor()
  await node(a).click()
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('tmgmind-2.9')).root.c[0].c[0].fill === '#123456',
  )
  assert.equal(await button('平移').getAttribute('aria-pressed'), 'true')
  await keys.press('Control+z')
  await button('框选').click()
  console.log('PASS brush in pan mode, restore preference')

  await page.locator('[data-tool="收起"]').click()
  await page.waitForFunction(() => document.querySelectorAll('[data-node]').length === 1)
  await keys.press('Insert')
  await page.locator('.rich-editor .edit').waitFor()
  assert.equal(await page.locator('[data-node]').count(), doc.root.c.length + 2)
  await keys.press('Escape')
  await keys.press('Control+z')
  await page.waitForFunction(() => document.querySelectorAll('[data-node]').length === 1)
  const imageDrop = await page.evaluateHandle(() => {
    const dt = new DataTransfer()
    const bytes = Uint8Array.from(
      atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),
      (c) => c.charCodeAt(0),
    )
    dt.items.add(new File([bytes], 'demo.png', { type: 'image/png' }))
    return dt
  })
  await page
    .locator('.drawing')
    .dispatchEvent('drop', { dataTransfer: imageDrop, clientX: blank[0], clientY: blank[1] })
  await page.locator('[data-node] image').waitFor()
  await keys.press('Control+z')
  await page.waitForFunction(() => document.querySelectorAll('[data-node]').length === 1)
  console.log(
    'PASS final pan position, saved hand mode, group preview, folded canvas free topic/image and undo',
  )

  // Offscreen blocks stay mounted. Fit, find and export must still see the full map.
  const large = seed(-1)
  large.k = 0
  large.root = topic(
    '模拟推广',
    Array.from({ length: 600 }, (_, i) => topic('模拟商品' + i)),
  )
  await page.locator('input[accept*=xmind]').setInputFiles({
    name: 'large.tmg.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(large)),
  })
  await page.waitForFunction(() => document.querySelectorAll('[data-node]').length === 601)
  await ready()
  const base = await scene()
  const boundsOnScreen = await page.locator('.drawing').boundingBox()
  const origin = [boundsOnScreen.x + 120, boundsOnScreen.y + 170]
  for (const cancel of [true, false]) {
    await mouse.move(...origin)
    await mouse.down({ button: 'right' })
    await mouse.move(origin[0] + 45, origin[1] + 35, { steps: 4 })
    await page.waitForSelector('.offscreen292', { state: 'attached' })
    assert.equal(await page.locator('[data-node]').count(), 601)
    assert(await node(large.root.id).isVisible())
    if (cancel) await keys.press('Escape')
    await mouse.up({ button: 'right' })
    await ready()
    assert(await node(large.root.id).isVisible())
    assert.equal((await scene()) === base, cancel)
  }
  assert((await page.locator('.offscreen292').count()) > 0)
  const waitSvg = page.waitForEvent('download')
  await page.locator('.exports .blue').click()
  await button('SVG 矢量图').click()
  const svg = readFileSync(await (await waitSvg).path(), 'utf8')
  assert.equal((svg.match(/data-node=/g) || []).length, 601)
  assert(!svg.includes('offscreen292'))
  assert(Number(svg.match(/height="([0-9]+)"/)[1]) > 20000)
  await keys.press('Control+0')
  await ready()
  assert.equal(await page.locator('.offscreen292').count(), 0)
  assert(await node(large.root.c[599].id).isVisible())
  console.log('PASS 601 nodes, offscreen paint, cancel, release and full SVG')

  assert.deepEqual(errors, [])
  console.log(
    'PASS left marquee, Ctrl add/toggle, Esc, right-click menus vs pan, Space, Ctrl+A scope/edit, hand preference, zoom and toolbar widths',
  )
} finally {
  await browser.close()
}
