import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright-core'

// Test the shared editor using isolated profiles. Native application menus and
// the physical trackpad still need a smoke test on macOS.
export async function checkInput(html) {
  const browser = process.env.TMG_TEST_WEBKIT
    ? await webkit.launch()
    : await chromium.launch({ channel: 'chrome' })
  try {
    for (const mac of [true, false]) {
      const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
      const errors = []
      page.setDefaultTimeout(6000)
      page.on('pageerror', (e) => errors.push(e.message))
      await page.addInitScript((mac) => {
        Object.defineProperty(navigator, 'platform', { value: mac ? 'MacIntel' : 'Win32' })
      }, mac)
      await page.route('**/*', (route) => {
        if (route.request().url() === 'https://editor.invalid/')
          return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
        return route.abort()
      })
      await page.goto('https://editor.invalid/')
      const key = (name) => page.keyboard.press(name)
      const mod = mac ? 'Meta+' : 'Control+'
      const count = (n) =>
        page.waitForFunction((size) => document.querySelectorAll('[data-node]').length === size, n)
      const selected = () => page.locator('[data-node] .halo[opacity="1"]').count()
      const scene = () =>
        page.locator('[data-scene]').evaluate((el) => {
          const { e, f } = el.transform.baseVal.getItem(0).matrix
          return [e, f, el.transform.baseVal.getItem(1).matrix.a]
        })
      const near = (actual, expected) =>
        actual.forEach((value, i) =>
          assert(Math.abs(value - expected[i]) < 0.001, `unexpected transform ${actual} vs ${expected}`),
        )
      const settle = () =>
        page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        )
      await count(17)
      await settle()
      await page.locator('button.help').click()
      const hints = (await page.locator('kbd').allTextContents()).join(' ')
      if (mac) {
        assert.match(hints, /⌘Z \/ ⇧⌘Z/)
        assert.match(hints, /⇧⌘S/)
        assert.doesNotMatch(hints, /Ctrl|Insert|Alt/)
      } else assert.match(hints, /Ctrl \+ Z \/ Y/)
      await key('Escape')
      const before = await scene()
      const svg = page.locator('svg.drawing')
      await svg.dispatchEvent('wheel', { deltaX: 7, deltaY: 12, bubbles: true, cancelable: true })
      await settle()
      const after = await scene()
      if (mac) {
        near(after, [before[0] - 7, before[1] - 12, before[2]])
        await svg.evaluate((drawing) => {
          const rect = drawing.getBoundingClientRect()
          for (const [type, scale] of [
            ['gesturestart', 1],
            ['gesturechange', 1.5],
            ['gesturechange', 2],
            ['gestureend', 2],
          ]) {
            const event = new Event(type, { bubbles: true, cancelable: true })
            Object.assign(event, { scale, clientX: rect.left + 100, clientY: rect.top + 120 })
            drawing.dispatchEvent(event)
          }
        })
        await settle()
        const pinch = await scene()
        near(pinch, [after[0] * 2 - 100, after[1] * 2 - 120, after[2] * 2])
        await svg.dispatchEvent('wheel', { metaKey: true, deltaY: 12, bubbles: true, cancelable: true })
        await settle()
        assert((await scene())[2] < pinch[2])
      } else assert(after[2] < before[2])
      await key(mod + '0')
      await settle()
      near(await scene(), before)
      await key(mod + 'a')
      await settle()
      assert.equal(await selected(), 17)
      await key('Escape')
      const leaf = page.locator('[data-node]').last()
      await leaf.dblclick()
      const edit = page.locator('.rich-editor .edit')
      await edit.fill('编辑中的文字')
      await key(mod + 'a')
      assert.equal(await selected(), 1)
      await key('End')
      await key('Backspace')
      assert.equal(await edit.inputValue(), '编辑中的文')
      await count(17)
      await key('Escape')
      await leaf.click()
      if (!mac) {
        // A real Backspace can trigger browser history navigation in WebKit.
        await page.locator('body').dispatchEvent('keydown', { key: 'Backspace', bubbles: true })
        await settle()
        await count(17)
      }
      await key(mac ? 'Backspace' : 'Delete')
      await count(16)
      await key(mod + 'z')
      await count(17)
      await key(mac ? 'Meta+Shift+z' : 'Control+y')
      await count(16)
      await key(mod + 'z')
      await count(17)
      for (const [shortcut, extension] of [
        ['s', '.tmg.json'],
        ['Shift+s', '.xmind'],
      ]) {
        const [download] = await Promise.all([page.waitForEvent('download'), key(mod + shortcut)])
        assert(download.suggestedFilename().endsWith(extension))
      }
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), key(mod + 'o')])
      assert.match(await picker.element().getAttribute('accept'), /xmind/)
      await picker.setFiles([])
      await key(mod + 'f')
      await page.locator('#find291').waitFor()
      await page.locator('nav').getByText('大纲', { exact: true }).click()
      const rows = page.locator('.ol-row input')
      await rows.last().click()
      const padding = () => rows.last().evaluate((input) => parseFloat(input.parentElement.style.paddingLeft))
      const oldIndent = await padding()
      await key(mod + 'Enter')
      await count(18)
      assert((await padding()) > oldIndent)
      assert.deepEqual(errors, [])
      await page.close()
      console.log(
        browser.browserType().name(),
        mac ? 'Mac' : 'Windows',
        'shortcut hints, navigation, wheel, edit, delete, undo/redo, save, XMind, open and outline passed',
      )
    }
  } finally {
    await browser.close()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await checkInput(readFileSync(process.argv[2] || 'dist/index.html'))
