import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { all, seed, topic } from './data.ts'

const question = '总结一下当前的思维导图'
const key = 'fixture-private-key'
const reply = '模拟回答：星空观测的五个分支。'
// Each folded branch alone exceeds the previous 120-title depth-first limit.
const branches = ['月面地形', '火星极冠', '木星卫星', '土星环', '银河旋臂'].map((title, i) => ({
  ...topic(
    title,
    Array.from({ length: 140 }, (_, j) => topic(`观测记录 ${i + 1}-${String(j + 1).padStart(3, '0')}`)),
  ),
  fold: true,
}))
const doc = seed(-1)
doc.root = {
  ...topic('星空观测日志', branches),
  note: 'fixture-private-note',
  owner: 'fixture-private-owner',
}
Object.assign(branches[0].c[0], {
  attachment: { name: 'fixture-private.txt', data: 'Zml4dHVyZS1wcml2YXRl' },
  url: 'https://fixture-private.invalid',
  product: { sku: 'fixture-private-sku', cost: 9876.54 },
})
branches.at(-1).c.at(-1).metrics = { paid: 9876.54 }
doc.title = '天文'
doc.index = 0
const other = topic('春季物候', [topic('山樱开放')])
doc.pages = [{ root: other, title: '植物', k: 0, links: [], index: 1 }]

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    serviceWorkers: 'block',
  })
  const calls = []
  const errors = []
  // All HTTP(S) traffic terminates in this context, including unexpected endpoints.
  await context.route(/^https?:/i, async (route) => {
    const req = route.request()
    if (
      req.url() !== 'https://api.deepseek.com/chat/completions' ||
      !['OPTIONS', 'POST'].includes(req.method())
    ) {
      errors.push('Unexpected endpoint or method')
      return route.abort()
    }
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization,content-type',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    calls.push(req.postDataJSON())
    await route.fulfill({ headers, json: { choices: [{ message: { content: reply } }] } })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  async function screenshot(name) {
    await page.getByText('已按可读比例打开').waitFor({ state: 'hidden' })
    await page.screenshot({ path: 'verify/ai-large-' + name + '.png' })
  }
  await page.goto(pathToFileURL('dist/index.html').href)
  const load = (name) =>
    page.locator('input[accept*=xmind]').setInputFiles({
      name: name + '.tmg.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(doc)),
    })
  await load('observations')
  // A selected child must not silently replace the root for whole-canvas summaries.
  await page.locator('[data-node="' + branches[0].id + '"]').click()
  await page.locator('nav').getByText('AI 对话', { exact: true }).click()
  const panel = page.locator('.ai-side29')
  const button = (name) => panel.getByRole('button', { name, exact: true })
  const input = panel.getByLabel('输入问题', { exact: true })
  await button('模型设置').click()
  await panel.getByLabel('API Key', { exact: true }).fill(key)
  await button('完成设置').click()
  await input.fill(question)
  assert.equal(await button('仅提问').getAttribute('aria-pressed'), 'true')
  assert.equal(await button('发送').isDisabled(), true, 'A map summary must not be sent without a map')
  await panel.locator('.ai-hint29').waitFor()
  assert.match(await panel.locator('.ai-hint29').innerText(), /画布|导图|范围/)
  await screenshot('hint')
  await button('当前主题').click()
  assert.equal(await input.inputValue(), question)
  assert.equal(await button('发送').isDisabled(), true, 'One selected title is not a map')
  assert.equal(calls.length, 0)

  const active = all(doc.root)
  const inactive = all(other)
  for (const [scope, expected] of [
    ['当前画布', active],
    ['整份导图', [...active, ...inactive]],
  ]) {
    const previous = calls.length
    if (previous) await input.fill(question)
    await button(scope).click()
    assert.equal(await input.inputValue(), question)
    assert.equal(await button('发送').isEnabled(), true)
    const coverage = await panel.locator('.ai-coverage29').innerText()
    assert.ok(coverage.includes(`${expected.length}/${expected.length} 个节点`), coverage)
    if (scope === '当前画布') await screenshot('sheet')
    await button('发送预览').click()
    const preview = await panel.locator('.ai-view > div > p').allTextContents()
    assert.equal(preview.length, 2, 'Changing scope must clear the previous conversation')
    assert.doesNotMatch(preview[0], /电商运营助手|推广归因成交额|不能把投产比当利润/)
    assert.ok(preview[1].includes(question))
    assert.ok(!preview[1].includes(reply))
    for (const node of expected) assert.ok(preview[1].includes(node.t), 'Missing title: ' + node.t)
    if (scope === '当前画布') {
      for (const node of inactive) assert.ok(!preview[1].includes(node.t), 'Another canvas leaked')
    }
    assert.equal(calls.length, previous, 'Selecting a scope or previewing it must not send anything')
    await button('发送').click()
    await panel.locator('.ai-assistant').waitFor()
    assert.equal(calls.length, previous + 1)
    const receipt = await panel.locator('.ai-receipt29').innerText()
    assert.ok(receipt.includes(scope) && receipt.includes(`${expected.length}/${expected.length}`), receipt)
    const payload = calls.at(-1)
    assert.doesNotMatch(JSON.stringify(payload), /fixture-private|Zml4dHVyZS1wcml2YXRl|9,?876\.54/)
    assert.deepEqual(
      payload.messages.map((m) => m.role),
      ['system', 'user'],
    )
    assert.deepEqual(
      payload.messages.map((m) => m.content),
      preview,
    )
  }

  // A larger revision of the same file reuses every node ID. Prior replies and
  // scope must be forgotten, even when the key remains available in memory.
  doc.root.t = '星空观测长记录'
  for (const branch of branches) {
    for (const child of branch.c) child.t += ' 观测时间及地理坐标'.repeat(18)
  }
  await load('revised-observations')
  await page
    .locator('[data-node="' + doc.root.id + '"]')
    .filter({ hasText: doc.root.t })
    .waitFor()
  assert.equal(await button('仅提问').getAttribute('aria-pressed'), 'true')
  assert.equal(await panel.locator('.ai-assistant').count(), 0)
  await button('总结当前画布').click()
  const consent = panel.locator('.ai-partial29 input')
  await consent.waitFor()
  assert.equal(await consent.isChecked(), false)
  assert.equal(await button('发送').isDisabled(), true)
  await screenshot('partial')
  await consent.check()
  assert.equal(await button('发送').isEnabled(), true)
  await button('发送预览').click()
  const excerpt = await panel.locator('.ai-view > div > p').allTextContents()
  assert.equal(excerpt.length, 2)
  assert.match(excerpt[1], /标题已缩短/)
  for (const branch of branches) assert.ok(excerpt[1].includes(branch.t))
  assert.equal(calls.length, 2, 'Accepting excerpts must never auto-send')
  await button('发送').click()
  await panel.locator('.ai-assistant').waitFor()
  assert.equal(calls.length, 3)
  assert.match(await panel.locator('.ai-receipt29').innerText(), /节选/)
  assert.deepEqual(
    calls[2].messages.map((m) => m.content),
    excerpt,
  )
  assert.doesNotMatch(JSON.stringify(calls[2]), /fixture-private|春季物候|模拟回答/)
  await button('整份导图').click()
  assert.equal(await consent.isChecked(), false, 'Consent must not follow a change in scope')
  assert.deepEqual(errors, [])
  console.log('PASS map-summary guard, 706/708 nodes, preview and privacy, same-ID reimport, excerpt consent')
} finally {
  await browser.close()
}
