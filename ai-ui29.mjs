import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { topic, seed } from './data.ts'

fs.mkdirSync('verify', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(4700)
  const key = 'testing-only-memory-key'
  const doc = seed(-1)
  const product = {
    ...topic('模拟围巾'),
    ad: { spend: 123, revenue: 456 },
    note: 'private-note-29',
    product: { sku: 'NOT_SHARED_001', cost: 4567.89 },
  }
  const node = topic('模拟促销', [product])
  doc.root = topic('模拟运营导图', [node, topic('排除其他分支的内容')])
  const log = [],
    errors = []
  let status = 200,
    delay = 0
  p.on('pageerror', (e) => errors.push(e.message))
  // Test transport terminates inside this isolated context. No upstream traffic.
  await p.route(/^https?:/, async (route) => {
    const req = route.request()
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization,content-type',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const id = log.length
    log.push({ url: req.url(), payload: req.postDataJSON(), key: req.headers()['authorization'] })
    const text = id === 0 ? '1. 复查库存\n2. 核对到手价' : '- 调整投放时段\n- 验证次日变化'
    const body =
      status === 200
        ? { choices: [{ message: { content: text } }] }
        : { error: { message: 'DO-NOT-ECHO ' + key } }
    if (delay) await new Promise((r) => setTimeout(r, delay))
    await route.fulfill({ status, headers: cors, json: body }).catch(() => {})
  })
  const box = p.locator('.ai-side29')
  const button = (name) => box.getByRole('button', { name, exact: true })
  const label = (name) => box.locator('[aria-label="' + name + '"]')
  const input = label('输入问题')
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
  const settle = () => p.waitForTimeout(180)
  const open = async () => {
    await p.locator('nav').getByText('AI 对话', { exact: true }).click()
    await input.waitFor()
    await settle()
  }
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.locator('input[accept*=xmind]').setInputFiles({
    name: 'test.tmg.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(doc)),
  })
  await p.locator('[data-node="' + node.id + '"]').click()
  await open()
  await button('模型设置').click()
  const secret = label('API Key')
  assert.equal(await label('模型名称').inputValue(), 'deepseek-flash')
  assert.equal(await label('API 地址').inputValue(), 'https://api.deepseek.com')
  await p.screenshot({ path: 'verify/model-settings.png' })
  await secret.fill(key)
  await button('完成设置').click()
  for (const preset of ['整理复盘待办', '策划商品主图', '诊断推广表现']) {
    await button(preset).click()
    assert.ok(await button('发送').isDisabled())
    assert.match(await box.locator('.ai-hint29').innerText(), /先选/)
  }
  await button('整个分支').click()
  const includeMetrics = box.getByLabel('附带经营数字')
  assert.ok(!(await includeMetrics.isChecked()))
  assert.ok(await button('发送').isDisabled())
  assert.match(await box.locator('.ai-hint29').innerText(), /经营数字/)
  await includeMetrics.check()
  assert.ok(await button('发送').isEnabled())
  await button('当前主题').click()
  assert.ok(!(await includeMetrics.isChecked()))
  await includeMetrics.check()
  assert.match(await box.locator('.ai-hint29').innerText(), /没有可用/)
  await button('仅提问').click()
  await input.fill('这张图怎么复制？')
  assert.ok(await button('发送').isEnabled())
  await input.fill('写两项排查行动')
  assert.equal(log.length, 0)
  await button('发送').click()
  await button('选取回答').waitFor()
  assert.equal(log.length, 1)
  assert.equal(log[0].url, 'https://api.deepseek.com/chat/completions')
  assert.equal(log[0].key, 'Bearer ' + key)
  assert.ok(!JSON.stringify(log[0].payload).includes('模拟'))
  await button('选取回答').click()
  await box.locator('.ai-options input').last().uncheck()
  await button('生成子主题').click()
  await settle()
  assert.deepEqual(
    (await state()).root.c[0].c.map((n) => n.t),
    ['模拟围巾', '复查库存'],
  )
  await input.fill('还有什么要做的？')
  await button('发送').click()
  await box.locator('.ai-assistant').nth(1).waitFor()
  assert.equal(log[1].payload.messages.length, 4)
  assert.match(log[1].payload.messages.at(-2).content, /到手价/)
  await button('整个分支').click()
  await box.getByText('附带经营数字', { exact: true }).click()
  await input.fill('复盘本分支')
  await button('发送预览').click()
  const preview = await box.locator('.ai-view').innerText()
  assert.match(preview, /模拟围巾/)
  assert.match(preview, /123\.00/)
  assert.doesNotMatch(preview, /private-note|NOT_SHARED|排除其他|4567|testing-only|到手价/)
  await button('发送').click()
  await button('选取回答').click()
  assert.doesNotMatch(
    JSON.stringify(log[2].payload),
    /private-note|NOT_SHARED|排除其他|4567|testing-only|到手价/,
  )
  await button('生成任务').click()
  await settle()
  assert.equal((await state()).root.c[0].c.filter((n) => n.task === false).length, 2)
  // A same-scope edit keeps prior turns. Their receipt must describe the
  // original three nodes, while the next request uses the updated five.
  assert.equal(await box.locator('.ai-assistant').count(), 1)
  assert.match(await box.locator('.ai-receipt29').innerText(), /3\/3/)
  assert.match(await box.innerText(), /5\/5 个节点/)
  assert.match(await box.innerText(), /导图已更新/)
  await p.screenshot({ path: 'verify/ai-branch.png' })
  await input.fill('第二项如何验证？')
  await button('发送预览').click()
  const nextPreview = await box.locator('.ai-view > div > p').allTextContents()
  assert.match(nextPreview.at(-2), /验证次日变化/)
  assert.match(nextPreview.at(-1), /5\/5 个节点/)
  await button('发送').click()
  await box.locator('.ai-assistant').nth(1).waitFor()
  assert.deepEqual(
    log.at(-1).payload.messages.map((m) => m.content),
    nextPreview,
  )
  assert.doesNotMatch(
    JSON.stringify(log.at(-1).payload),
    /receipt|private-note|NOT_SHARED|排除其他|testing-only|到手价/,
  )
  assert.doesNotMatch(await box.innerText(), /导图已更新/)
  assert.match(await box.locator('.ai-receipt29').first().innerText(), /3\/3/)
  assert.match(await box.locator('.ai-receipt29').last().innerText(), /5\/5/)
  await p.locator('header button[title*="撤销"]').first().click()
  await settle()
  assert.equal((await state()).root.c[0].c.filter((n) => n.task === false).length, 0)
  assert.ok(!JSON.stringify(await state()).includes(key))
  assert.equal(await p.evaluate((k) => JSON.stringify(localStorage).includes(k), key), false)
  await button('模型设置').click()
  await label('服务商').selectOption('custom', { force: true })
  assert.equal(await secret.inputValue(), '')
  await label('API 地址').fill('https://example.invalid/v1')
  await label('模型名称').fill('test-only')
  await secret.fill(key)
  await button('完成设置').click()
  assert.equal(await box.locator('.ai-assistant').count(), 0)
  status = 401
  await input.fill('验证错误提示')
  await button('发送').click()
  await button('重试').waitFor()
  assert.equal(log.at(-1).url, 'https://example.invalid/v1/chat/completions')
  assert.equal(log.at(-1).payload.model, 'test-only')
  assert.doesNotMatch(await box.innerText(), /DO-NOT-ECHO|testing-only/)
  status = 200
  delay = 700
  await button('重试').click()
  await button('停止').click()
  await p.waitForTimeout(800)
  assert.equal(await box.locator('.ai-assistant').count(), 0)
  await button('模型设置').click()
  await label('API 地址').fill('http://localhost:11434/v1')
  assert.equal(await secret.inputValue(), '')
  await button('完成设置').click()
  await p.setViewportSize({ width: 1050, height: 680 })
  await settle()
  await p.screenshot({ path: 'verify/ai-narrow.png' })
  const sendBox = await button('发送').boundingBox()
  assert.ok(sendBox && sendBox.y + sendBox.height <= 680)
  await button('收起 AI 对话').click()
  await p.locator('[data-node="' + node.id + '"]').click({ button: 'right' })
  await p.getByText('就此主题问 AI', { exact: true }).click()
  await input.waitFor()
  assert.equal(await button('当前主题').getAttribute('aria-pressed'), 'true')
  await button('发送预览').click()
  assert.match(await box.locator('.ai-view').innerText(), /模拟促销/)
  assert.doesNotMatch(await box.locator('.ai-view').innerText(), /模拟围巾|排除其他分支/)
  await p.reload()
  await open()
  await button('模型设置').click()
  assert.equal(await secret.inputValue(), '')
  assert.equal(await label('模型名称').inputValue(), 'deepseek-flash')
  assert.deepEqual(errors, [])
  console.log(
    'PASS mock AI default/custom, multi-turn, context exclusions, partial adoption, task undo, 401, stop, key isolation, narrow window',
  )
} finally {
  await browser.close()
}
