import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { existsSync, readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { topic, seed } from './data.ts'
import { applyFont, knownFamily, validFont } from './fonts292.ts'
import { storageKey } from './cache.ts'
import { zipSync } from 'fflate'
assert.equal(knownFamily('SimSun'), '宋体')
assert.equal(validFont('invalid, url(https://example.invalid)'), false)
const leaf = {
  ...topic('隐藏的价格'),
  font: '黑体',
  size: 26,
  runs: [{ start: 0, end: 2, bold: true, size: 30, ink: '#123456' }],
}
const d = seed(-1)
d.root = {
  ...topic('新品计划', [
    { ...topic('价格', [{ ...topic('下级', [leaf]), fold: true }]), font: '宋体', fold: true },
    topic('商品'),
  ]),
  size: 31,
}
d.pages = [{ k: 1, index: 1, title: '第二页', root: topic('另一张画布', [topic('第二个分支')]), links: [] }]
const copy = applyFont(d, '微软雅黑', true, true)
assert.equal(copy.root.c[0].c[0].c[0].size, undefined)
assert.equal(leaf.size, 26)
assert.deepEqual(copy.root.c[0].c[0].c[0].runs, [{ start: 0, end: 2, bold: true, ink: '#123456' }])
const browser = await chromium.launch({ channel: 'chrome' })
mkdirSync('verify', { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(/^https?:/i, (r) => {
    errors.push('network')
    return r.abort()
  })
  p.setDefaultTimeout(6500)
  const button = (s, box = p) => box.getByRole('button', { name: s, exact: true }).first()
  const fontButton = p.locator('[data-tool="字体"]')
  const dialog = p.locator('dialog.font292')
  const click = (s) => button(s, dialog).click()
  const tool = (s) => p.locator('[data-tool="' + s + '"]').click()
  const state = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), storageKey)
  const nodes = (n) => p.waitForFunction((n) => document.querySelectorAll('[data-node]').length === n, n)
  const load = (doc) =>
    p
      .locator('input[accept*=xmind]')
      .setInputFiles({
        name: 'demo.tmg.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(doc)),
      })
  const undo = () => p.keyboard.press('Control+z')
  await p.goto(pathToFileURL('dist/index.html').href)
  await nodes(17)
  await load(d)
  await nodes(3)
  await tool('收起')
  await nodes(1)
  await tool('层级')
  await button('展开至二级').click()
  await nodes(4)
  await tool('展开')
  await nodes(5)
  await undo()
  await nodes(4)
  await tool('层级')
  await button('展开至一级').click()
  await nodes(3)
  await fontButton.click()
  await click('楷体')
  await click('只换字体')
  let data = await state()
  assert.equal(data.root.c[0].c[0].c[0].font, '楷体')
  assert.equal(data.root.size, 31)
  assert.ok(!data.pages[0].root.font)
  await undo()
  assert.equal((await state()).root.c[0].font, '宋体')
  await tool('字体')
  await click('全部画布')
  await click('一键应用')
  data = await state()
  assert.equal(data.pages[0].root.font, '微软雅黑')
  assert.equal(data.root.size, undefined)
  assert.ok(data.root.c[0].fold)
  await tool('字体')
  await click('黑体')
  await click('设为新建默认')
  await dialog.locator('input[type=checkbox]').check()
  await p.keyboard.press('Escape')
  await p.reload()
  await nodes(3)
  await p.locator('.logo').click()
  await button('新建空白导图').click()
  await nodes(1)
  assert.equal((await state()).root.font, '黑体')
  await load(d)
  await nodes(3)
  assert.equal((await state()).pages[0].root.font, '黑体')
  await undo()
  assert.equal((await state()).root.c[0].font, '宋体')
  await tool('字体')
  await dialog.locator('input[type=checkbox]').uncheck()
  const upload = dialog.locator('input[type=file]')
  await upload.setInputFiles({ name: 'bad.ttf', mimeType: 'font/ttf', buffer: Buffer.from('fake') })
  await dialog.getByText(/无法读取/).waitFor()
  await p.keyboard.press('Escape')
  const zip = zipSync({
    'content.json': Buffer.from(
      JSON.stringify([
        {
          id: 'test',
          title: '导入画布',
          rootTopic: {
            id: 'main',
            title: 'XMind 文件',
            style: { properties: { 'fo:font-family': 'SimSun', 'fo:font-size': '23pt' } },
          },
        },
      ]),
    ),
  })
  await p
    .locator('input[accept*=xmind]')
    .setInputFiles({ name: 'demo.xmind', mimeType: 'application/octet-stream', buffer: Buffer.from(zip) })
  await nodes(1)
  assert.equal((await state()).root.font, '宋体')
  await tool('字体')
  await click('微软雅黑')
  await click('只换字体')
  assert.equal((await state()).root.size, 23)
  await undo()
  assert.equal((await state()).root.font, '宋体')
  console.log(
    'PASS 2.9.2 level toolbar, style vs font only, folded and multi-sheet, preferences, undo after import, XMind family, invalid font',
  )
  if (process.argv.includes('--optional-fonts')) {
    await load(d)
    await nodes(3)
    for (const [filename, label, css] of [
      ['SourceHanSansCN-Regular.otf', '思源黑体 CN', 'Source Han Sans CN'],
      ['LXGWWenKai-Regular.ttf', '霞鹜文楷', 'LXGW WenKai'],
    ]) {
      const path = 'verify/fontsource/' + filename
      assert.ok(existsSync(path))
      await tool('字体')
      await upload.setInputFiles(path)
      await dialog.getByText(/已添加到本机/).waitFor({ timeout: 15000 })
      assert.equal(await button(label, dialog).getAttribute('aria-pressed'), 'true')
      await click('全部画布')
      await click('只换字体')
      await p.waitForFunction(
        (font) => document.querySelector('[data-node] text').style.fontFamily.includes(font),
        css,
      )
      await p.reload()
      await nodes(3)
      assert.ok(
        await p.evaluate(
          (font) =>
            [...document.fonts].some((face) => face.family.includes(font) && face.status === 'loaded'),
          css,
        ),
      )
      await tool('字体')
      await button(label, dialog).click()
      await p.screenshot({ path: 'verify/font-' + css.split(' ')[0] + '.png' })
      await p.keyboard.press('Escape')
      assert.equal((await state()).root.c[0].c[0].c[0].font, css)
      const download = p.waitForEvent('download', { timeout: 24000 })
      await p.locator('.exports .blue').click()
      await button('PNG 图片').click()
      const f = await download
      assert.ok(readFileSync(await f.path()).length > 1200)
      console.log('PASS offline load, restart and PNG', label)
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
