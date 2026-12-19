import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { topic, seed } from './data.ts'
import { replaceRuns } from './rich.ts'
import { storageKey } from './cache.ts'
const inner = [{ start: 2, end: 4, bold: true }]
assert.deepEqual(replaceRuns(inner, '春款上新春款', '春款', '新品类', '新品类上新新品类'), [
  { start: 3, end: 5, bold: true },
])
assert.deepEqual(
  replaceRuns([{ start: 0, end: 6, ink: '#224466' }], '春款上新春款', '春款', '新', '新上新新'),
  [{ start: 0, end: 4, ink: '#224466' }],
)
mkdirSync('verify', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(/^https?:/, (r) => {
    errors.push('external request')
    return r.abort()
  })
  await p.goto(pathToFileURL('dist/index.html').href)
  const load = (doc) =>
    p.locator('input[accept*=xmind]').setInputFiles({
      name: 'test.tmg.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(doc)),
    })
  const state = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
  const history = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key + '-versions')), storageKey)
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const current = topic('春款上新春款')
  current.runs = inner
  const memo = { ...topic('备货日期'), note: '春款备注内容' }
  const far = topic('春款上架')
  const folded = { ...topic('发布节奏', [far]), fold: true }
  const doc = seed(-1)
  doc.root = topic('上新规划', [current, memo])
  doc.title = '计划'
  doc.index = 0
  doc.pages = [{ root: topic('选品', [folded]), title: '选品', index: 1, k: 0, links: [] }]
  const node = (id) => p.locator('[data-node="' + id + '"]')
  await load(doc)
  await node(current.id).waitFor()
  await p.keyboard.press('Control+f')
  const q = p.getByPlaceholder('输入关键词')
  await q.fill('春款')
  const matches = p.locator('.results291 button:not(.more291)')
  assert.equal(await matches.count(), 1)
  await p.getByLabel('含备注', { exact: true }).check()
  assert.equal(await matches.count(), 2)
  await btn('全部画布').click()
  assert.equal(await matches.count(), 3)
  assert.equal(await p.getByPlaceholder('替换为').count(), 0)
  await matches.last().click()
  await node(far.id).waitFor()
  assert.equal((await state()).title, '选品')
  await p.screenshot({ path: 'verify/search-all.png' })
  await q.press('Enter')
  await node(current.id).waitFor()
  await btn('当前画布').click()
  await p.getByPlaceholder('替换为').fill('新品类')
  await p.locator('.left button.new').click()
  let saved = await state()
  assert.equal(saved.root.c[0].t, '新品类上新新品类')
  assert.equal(saved.root.c[1].note, '春款备注内容')
  assert.equal(saved.pages[0].root.c[0].c[0].t, far.t)
  assert.deepEqual(saved.root.c[0].runs, [{ start: 3, end: 5, bold: true }])
  await p.keyboard.press('Control+z')
  assert.equal((await state()).root.c[0].t, current.t)
  await q.fill('春款')
  await p.getByPlaceholder('替换为').fill('中'.repeat(5001))
  await p.locator('.left button.new').click()
  await p.locator('.find-tip291[role=alert]').waitFor()
  assert.equal((await state()).root.c[0].t, current.t)
  const second = structuredClone(doc)
  second.root.t = '新副本'
  await load(second)
  await p.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).root.t === '新副本', storageKey)
  await p.reload()
  await node(current.id).waitFor()
  assert.ok((await history()).some((v) => v.doc.root.id === doc.root.id && v.doc.root.t === doc.root.t))
  assert.equal((await state()).root.t, '新副本')
  await p.setViewportSize({ width: 1050, height: 680 })
  await btn('联系作者').click()
  await p.locator('.letter29[open]').waitFor()
  const items = [
    ['个人微信', 'assets/author-wechat.jpg'],
    ['公众号', 'assets/author-account.png'],
  ]
  for (const [name, path] of items) {
    const img = p.locator('.contact29').getByAltText(name + '二维码', { exact: true })
    if (!existsSync(path)) {
      assert.equal(await img.count(), 0)
      continue
    }
    const raw = (await img.getAttribute('src')).split(',')[1]
    assert.ok(Buffer.from(raw, 'base64').equals(readFileSync(path)))
  }
  await btn('使用许可').click()
  const license = p.locator('.license291[open] .text291')
  await license.waitFor()
  assert.equal(await license.textContent(), readFileSync('LICENSE', 'utf8').trim())
  assert.equal(await license.evaluate((el) => el.scrollWidth > el.clientWidth), false)
  await p.screenshot({ path: 'verify/license291.png' })
  await p.keyboard.press('Escape')
  await p.locator('.letter29[open]').waitFor()
  await p.keyboard.press('Escape')
  const large = seed(-1)
  const last = topic('目标节点161')
  large.root = topic('目录', [
    {
      ...topic('折叠主题', [...Array.from({ length: 160 }, (_, i) => topic('目标节点' + (i + 1))), last]),
      fold: true,
    },
  ])
  await load(large)
  await node(large.root.id).waitFor()
  await p.keyboard.press('Control+f')
  await q.fill('目标节点')
  assert.equal(await matches.count(), 80)
  await q.press('Shift+Enter')
  await node(last.id).waitFor()
  assert.equal(await matches.count(), 1)
  assert.match(await matches.first().innerText(), /目标节点161/)
  await q.press('Enter')
  assert.equal(await matches.count(), 80)
  assert.deepEqual(errors, [])
  console.log(
    'PASS literal replace styles and overflow guard, across sheets and collapsed titles, notes, same-ID recovery, offline QR integrity',
  )
} finally {
  await browser.close()
}
