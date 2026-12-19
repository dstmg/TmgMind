import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { seed, topic } from './data.ts'
fs.mkdirSync('verify', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(4300)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(/^https?:/, (r) => {
    errors.push('unexpected network')
    return r.abort()
  })
  const url = pathToFileURL('dist/index.html').href
  const settle = () => p.waitForTimeout(150)
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
  const file = p.locator('input[accept*=xmind]')
  const btn = (s) => p.getByRole('button', { name: s, exact: true })
  const title = (s) => p.getByTitle(s, { exact: true })
  const doc = seed(-1)
  const child = topic('环比变化')
  const card = {
    ...topic('第二月 · 30 天', [child, topic('支付变化')]),
    width: 248,
    metrics: { paid: 19990 },
    ad: { spend: 438, revenue: 2331 },
    note: '模拟数据',
  }
  const d1 = {
    ...topic('第一月 · 31 天', [topic('指标说明')]),
    width: 226,
    metrics: { paid: 18100 },
    ad: { spend: 378, revenue: 2482 },
  }
  doc.root = topic('运营复盘 · 模拟', [d1, card, topic('接下来做什么'), topic('数据范围')])
  doc.title = '月度'
  doc.index = 0
  doc.pages = Array.from({ length: 14 }, (_, i) => ({
    root: topic('模拟画布 ' + (i + 1)),
    index: i + 1,
    k: 0,
    links: [],
    title: i === 13 ? '最后一张画布' : '模拟画布 ' + (i + 1),
  }))
  doc.root.c[2].jump = doc.pages.at(-1).root.id
  const locator = (id) => p.locator('[data-node="' + id + '"]')
  const pt = (id) =>
    locator(id).evaluate((el) => {
      let m = el.getScreenCTM()
      return [m.e, m.f]
    })
  const offset = (a, b) => a.map((v, i) => v + b[i])
  const near = (a, b) =>
    assert.ok(
      a.every((v, i) => Math.abs(v - b[i]) < 1.2),
      a + ' != ' + b,
    )
  const press = async (key) => {
    await p.keyboard.press(key)
    await settle()
  }
  const depart = async (id, delta, grab = [-37, 6]) => {
    const s = offset(await pt(id), grab)
    await p.mouse.move(...s)
    await p.mouse.down()
    await p.mouse.move(...offset(s, delta), { steps: 7 })
    await settle()
  }
  await p.goto(url)
  await file.setInputFiles({
    name: 'mock.tmg.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  })
  await locator(card.id).waitFor()
  for (const [width, height] of [
    [1050, 680],
    [1366, 768],
    [1830, 975],
  ]) {
    await p.setViewportSize({ width, height })
    await settle()
    await p.locator('.logo').click()
    const menu = p.locator('.file .float')
    await menu.waitFor()
    const bad = await menu
      .locator('button span,button small')
      .evaluateAll((els) =>
        els
          .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().height > 23)
          .map((el) => el.textContent),
      )
    assert.deepEqual(bad, [])
    await press('Escape')
    await btn('联系作者').click()
    await p.locator('.letter29[open]').waitFor()
    const content = await p.locator('.letter29').innerText()
    assert.match(content, /15 年/)
    assert.match(content, /VIP 群/)
    assert.match(content, /不懂代码/)
    assert.match(content, /祝每一个用这个思维导图的电商人都能爆单！/)
    assert.match(content, /电商腿毛哥/)
    assert.equal(await p.locator('.letter29').evaluate((el) => el.scrollWidth > el.clientWidth), false)
    await p.screenshot({ path: 'verify/author-' + width + '.png' })
    for (const [name, tag] of [
      ['个人微信', 'wechat'],
      ['公众号', 'account'],
    ]) {
      const qrButton = btn('放大' + name + '二维码')
      if (!(await qrButton.count())) continue
      const small = qrButton.locator('img')
      await small.screenshot({ path: 'verify/qr-' + tag + '-' + width + '.png' })
      await qrButton.click()
      const large = p.getByAltText(name + '大图', { exact: true })
      await large.waitFor()
      assert.ok(await large.evaluate((e) => e.naturalWidth > 0 && e.clientWidth > 250))
      assert.equal(await large.getAttribute('src'), await small.getAttribute('src'))
      await large.screenshot({ path: 'verify/qr-large-' + tag + '-' + width + '.png' })
      if (tag === 'wechat') await press('Escape')
      else await btn('返回作者寄语').click()
      await p.locator('.letter29[open]').waitFor()
      assert.equal(await p.locator('.qr-preview29[open]').count(), 0)
    }
    await press('Escape')
    assert.equal(await p.locator('.letter29[open]').count(), 0)
    const tabs = p.locator('.pages')
    await tabs.locator('button').last().click()
    await settle()
    assert.equal((await state()).title, '最后一张画布')
    const inView = () =>
      tabs.evaluate((el) => {
        const a = el.getBoundingClientRect(),
          b = el.querySelector('.chosen').getBoundingClientRect()
        return b.left >= a.left - 1 && b.right <= a.right + 1
      })
    assert.ok(await inView())
    await tabs.locator('button').first().click()
    await settle()
    assert.ok(await inView())
  }
  console.log('PASS menu, author letter and 15-sheet scroll at three widths')
  const start = await pt(card.id),
    kid = await pt(child.id),
    other = await pt(d1.id),
    delta = [27, 32]
  await depart(card.id, delta)
  near(await pt(card.id), offset(start, delta))
  near(await pt(child.id), offset(kid, delta))
  near(await pt(d1.id), other)
  assert.equal((await state()).root.c[1].offset, undefined)
  await p.screenshot({ path: 'verify/drag-preview.png' })
  await p.mouse.up()
  await settle()
  near(await pt(card.id), offset(start, delta))
  assert.ok((await state()).root.c[1].offset)
  assert.equal((await state()).root.c[1].float, undefined)
  assert.equal((await state()).root.c[1].c[0].id, child.id)
  await press('Control+z')
  near(await pt(card.id), start)
  await press('Control+y')
  near(await pt(card.id), offset(start, delta))
  await depart(card.id, [16, -30])
  await press('Escape')
  await p.mouse.up()
  await settle()
  near(await pt(card.id), offset(start, delta))
  assert.equal(await p.locator('.ghost').count(), 0)
  await depart(card.id, [-12, 18])
  await p.mouse.move(1, 1)
  await p.mouse.up()
  await settle()
  near(await pt(card.id), offset(start, delta))
  const storage = (await state()).root.c[1].offset
  await p.reload()
  await locator(card.id).waitFor()
  await settle()
  assert.deepEqual((await state()).root.c[1].offset, storage)
  const xdownload = p.waitForEvent('download')
  await press('Control+Shift+s')
  const snap = await xdownload
  await snap.saveAs('verify/offset.xmind')
  await locator(card.id).click({ button: 'right' })
  await p.getByText('恢复自动位置', { exact: true }).first().click()
  await settle()
  assert.equal((await state()).root.c[1].offset, undefined)
  await file.setInputFiles('verify/offset.xmind')
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('tmgmind-2.9')).root.c[1].offset)
  assert.deepEqual((await state()).root.c[1].offset, storage)
  await press('Control+0')
  await p.keyboard.down('Shift')
  const dest = offset(await pt(card.id), [0, 172])
  await depart(card.id, [0, 172])
  await p.mouse.up()
  await p.keyboard.up('Shift')
  await settle()
  const floated = (await state()).root.c.find((n) => n.id === card.id)
  assert.ok(floated.float)
  assert.equal(floated.offset, undefined)
  near(await pt(card.id), dest)
  await press('Control+z')
  assert.equal((await state()).root.c[1].float, undefined)
  console.log(
    'PASS card follows off-center drag, children, cancel, undo, reload, reset, XMind and explicit detach',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
