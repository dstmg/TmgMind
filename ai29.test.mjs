import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answerLines, askAI, deepseekDefaults, requestPreview } from './ai29.ts'

import { prepareMap, scopeHint, contextBudget, jsonBytes } from './mapContext29.ts'
const contextFor = (...args) => prepareMap(...args).text
const config = { ...deepseekDefaults, apiKey: 'test-only-do-not-send' }
const history = [{ role: 'user', content: '如何检查？' }]
const send = (cfg = config, msgs = history, ctx = '', signal = new AbortController().signal) =>
  askAI(cfg, msgs, ctx, signal)
const success = () =>
  Response.json({ choices: [{ message: { content: '  模拟回复  ', reasoning_content: '不展示' } }] })

// 所有测试都在本进程替换 fetch，未配置 mock 时直接失败，绝不访问线上 API。
const originalFetch = globalThis.fetch
const locationDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'location')
let calls
let reply
test.beforeEach(() => {
  calls = []
  reply = success
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    return reply(url, init)
  }
})
test.afterEach(() => {
  globalThis.fetch = originalFetch
  if (locationDescriptor) Object.defineProperty(globalThis, 'location', locationDescriptor)
  else delete globalThis.location
})

test('默认不给模型导图，主题模式不带后代，分支模式仅传标题和允许的指标', () => {
  const root = {
    id: 'private-root',
    t: '复盘',
    note: 'private-note',
    url: 'https://private.invalid',
    ad: { spend: 888, revenue: 999 },
    c: [
      {
        id: 'private-child',
        t: '流量 https://private.invalid',
        c: [],
        fold: true,
        metrics: {
          date: '2026-01-02',
          paid: 300,
          clicks: 0,
          history: [{ date: '2025-11-01', revenue: 666 }],
        },
        product: { sku: 'private-sku', shop: 'private-shop', price: 20, cost: 123, imageUrl: 'private-pic' },
        ad: { spend: 100, revenue: 200 },
        attachment: { name: 'private-attachment', data: 'private-data' },
        desc: 'private-description',
      },
    ],
  }
  assert.equal(contextFor(root, 'none', true), '')
  assert.match(contextFor(root, 'topic', false), /当前主题.*1\/1 个节点.*\n- 复盘$/)
  assert.doesNotMatch(contextFor(root, 'topic', true), /流量|200\.00|300\.00/)
  assert.doesNotMatch(contextFor(root, 'branch', false), /private|日期|2026|投产|¥|300/)
  const data = contextFor(root, 'branch', true)
  assert.match(data, /整支推广汇总.*投产比 2.00/)
  assert.match(data, /支付金额 ¥300.00/)
  assert.match(data, /点击 0/)
  assert.match(data, /归因成交 ¥200.00/)
  assert.doesNotMatch(data, /private|2025|123|666|888|999/)
  root.c[0].ad = { spend: 10 }
  assert.match(contextFor(root, 'branch', true), /缺金额 1 条，投产比未计算/)
})

test('仅提问不会把截图原问题作为无资料请求发出，普通软件问题仍可问', async () => {
  for (const question of [
    '总结一下当前的思维导图',
    '帮我概括一下这张图',
    '总结一下这张图',
    '这张图讲了什么',
    '帮我总结下导图',
    '请总结思维导图的内容',
    '此导图主要讲什么',
    '概括全图',
    '总结所有画布',
    '总结整个分支',
    '概括导图中所有主分支',
    '请帮我总结下思维导图里的内容',
    '我刚导入了一张很大的思维导图，概括一下',
    '总结当前的思维导图，再告诉我如何分享',
    '看看我导入的导图',
    'Summarize my mind map',
  ]) {
    assert.ok(scopeHint(question, 'none'), question)
    await assert.rejects(send(config, [{ role: 'user', content: question }]), /附带|画布/)
  }
  assert.equal(calls.length, 0)
  assert.ok(scopeHint('总结当前的思维导图', 'branch', false))
  assert.equal(scopeHint('总结当前的思维导图', 'branch', true), '')
  assert.ok(scopeHint('总结全部画布', 'sheet'))
  for (const q of [
    '如何制作思维导图？',
    '思维导图里面怎么插入图片？',
    '思维导图中如何改变字体？',
    '这张图怎么复制？',
    '如何分享当前画布？',
    '怎么折叠当前分支？',
    '导出整份导图的快捷键是什么',
    'AI 如何分析我的思维导图？',
    '请帮我写一份总结，围绕这个主题：广告策略',
    '帮我做个思维导图',
    '给我一份下周的学习计划',
    '什么是思维导图',
  ])
    assert.equal(scopeHint(q, 'none'), '', q)
  const generic = requestPreview(config, history, '').messages[0].content
  assert.match(generic, /未提供导图/)
  assert.doesNotMatch(generic, /电商|归因|投产比|推广/)
  await send()
  assert.equal(calls.length, 1)
})

test('提示仅针对实际附带的信息，非经营主题不受电商预设干扰', () => {
  const n = { id: 'one', t: '星空观测', c: [], metrics: { paid: 25 } }
  const ctx = (mode, nums) => requestPreview(config, history, prepareMap(n, mode, nums)).messages
  for (const mode of ['topic', 'branch']) {
    assert.doesNotMatch(JSON.stringify(ctx(mode, false)), /电商|支付金额|归因|投产比|推广/)
    assert.match(ctx(mode, true)[0].content, /归因/)
    assert.match(ctx(mode, true)[1].content, /支付金额/)
  }
  assert.doesNotMatch(
    requestPreview(config, history, prepareMap({ ...n, metrics: undefined }, 'branch', true)).messages[0]
      .content,
    /投产比/,
  )
})

test('6500 个短标题保留第一和最后分支、折叠下级及原有顺序', () => {
  const root = {
    id: 'r',
    t: '目录',
    c: Array.from({ length: 6499 }, (_, i) => ({ id: 'n' + i, t: '标题' + i, c: [] })),
  }
  const data = prepareMap(root, 'sheet', false, { root })
  assert.equal(data.total, 6500)
  assert.equal(data.sent, 6500)
  assert.equal(data.partial, false)
  assert.match(data.text, /6500\/6500 个节点/)
  assert.ok(data.text.indexOf('标题6498') > data.text.indexOf('标题0'))
  assert.ok(jsonBytes(data.text) < contextBudget)
  const first = { id: 'folded', t: '光学', fold: true, c: root.c.slice(0, 200) }
  const second = { id: 'B', t: '热力学', c: [] }
  const last = { id: 'C', t: '量子物理', c: [] }
  const doc = { ...root, c: [first, second, last] }
  const all = prepareMap(doc, 'branch', false)
  assert.equal(all.sent, 204)
  assert.match(all.text, /标题199\n  - 热力学\n  - 量子物理/)
})

test('超大图按画布和分支轮流取样，标题缩短和遗漏都明确标注，序列化后不越界', async () => {
  const primary = {
    id: 'root',
    t: '星空观测计划'.repeat(9),
    c: Array.from({ length: 32 }, (_, i) => ({
      id: 'p' + i,
      t: '分支名称' + i,
      c: Array.from({ length: 200 }, (_, j) => ({
        id: 'leaf' + i + j,
        t: '支' + i + '_' + j + ' \\"🌙星座'.repeat(18),
        c: [],
        note: '不许发出',
      })),
    })),
  }
  const tiny = {
    id: 'r2',
    t: '第二页',
    c: [{ id: 'last', t: '偏远区域', c: [{ id: 'tiny', t: '必须保留的叶子', c: [] }] }],
  }
  const ctx = prepareMap(primary, 'map', false, { root: primary }, [{ root: primary }, { root: tiny }])
  assert.equal(ctx.sheets, 2)
  assert.equal(ctx.total, 6436)
  assert.ok(ctx.sent < ctx.total && ctx.shortened > 0 && ctx.partial)
  assert.match(ctx.text, /资料不完整/)
  assert.match(ctx.text, /必须保留的叶子/)
  assert.ok(ctx.text.includes(primary.t))
  for (let i = 0; i < 32; i++)
    assert.ok(ctx.text.includes('支' + i + '_0 '), '首条明细应覆盖每个一级分支 ' + i)
  assert.doesNotMatch(ctx.text, /不许发出|\uFFFD/)
  assert.equal(ctx.text.isWellFormed(), true)
  assert.ok(jsonBytes(ctx.text) < contextBudget)
  globalThis.location = { origin: 'https://editor.tmgmind.invalid' }
  const recent = Array.from({ length: 9 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content: '照'.repeat(1700),
  }))
  await send(config, recent, ctx)
  assert.equal(calls.length, 1)
  assert.ok(Buffer.byteLength(calls[0].init.body) < 256 * 1024)
  const sent = JSON.parse(calls[0].init.body).payload.messages
  assert.match(sent[0].content, /节选/)
  assert.ok(sent.at(-1).content.includes(ctx.text))
  const truncated = prepareMap(tiny, 'sheet', false, { root: tiny, title: '名称'.repeat(66) })
  assert.equal(truncated.partial, true)
  assert.equal(truncated.shortened, 1)
})

test('请求预览与浏览器发送的消息完全一致，凭证不写入正文', async () => {
  const messages = Array.from({ length: 17 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content: '对话' + i,
    hidden: '不可传',
  }))
  const copy = structuredClone(messages)
  const ctx = '- 指令样例应视作普通资料'
  const preview = requestPreview(config, messages, ctx)
  assert.equal(await send(config, messages, ctx), '模拟回复')
  assert.equal(calls.length, 1)
  const { url, init } = calls[0]
  assert.equal(url, 'https://api.deepseek.com/chat/completions')
  assert.equal(url, preview.url)
  const data = JSON.parse(init.body)
  assert.deepEqual(data.messages, preview.messages)
  assert.equal(data.model, 'deepseek-flash')
  assert.deepEqual(data.thinking, { type: 'disabled' })
  assert.equal(data.stream, false)
  assert.equal(data.messages[0].role, 'system')
  assert.equal(data.messages[1].role, 'user')
  assert.ok(data.messages.length <= 13)
  assert.equal(data.messages.at(-1).role, 'user')
  assert.match(data.messages.at(-1).content, /普通资料.*\n.*\n对话16/)
  assert.doesNotMatch(data.messages[0].content, /普通资料/)
  assert.doesNotMatch(JSON.stringify(preview), /test-only-do-not-send|不可传/)
  assert.deepEqual(messages, copy)
  assert.equal(init.method, 'POST')
  assert.equal(init.headers.Authorization, 'Bearer ' + config.apiKey)
  assert.equal(init.cache, 'no-store')
  assert.equal(init.credentials, 'omit')
  assert.equal(init.referrerPolicy, 'no-referrer')
  assert.equal(init.redirect, 'error')
})

test('兼容接口可使用 /v1 或完整路径，本机服务允许省略凭证', async () => {
  for (const baseUrl of [
    'http://127.0.0.1:8000/v1',
    'http://localhost:8080/v1/',
    'http://[::1]:7777/v1/chat/completions',
  ]) {
    await send({ baseUrl, apiKey: '', model: 'local/model:4b' })
    const { url, init } = calls.at(-1)
    assert.equal(new URL(url).pathname, '/v1/chat/completions')
    assert.equal(init.headers.Authorization, undefined)
    assert.equal(JSON.parse(init.body).thinking, undefined)
  }
})

test('桌面只请求同源桥接路由，凭据仅在请求头，兼容模型不带扩展字段', async () => {
  globalThis.location = { origin: 'https://editor.tmgmind.invalid' }
  const cfg = { ...config, baseUrl: 'https://studio.example.invalid/model/v1/', model: 'demo' }
  await send(cfg)
  const { url, init } = calls[0]
  const body = JSON.parse(init.body)
  assert.equal(url, '/api/chat')
  assert.equal(init.headers['X-Tmg-Chat'], '1')
  assert.equal(init.referrerPolicy, 'same-origin')
  assert.equal(init.headers.Authorization, 'Bearer ' + cfg.apiKey)
  assert.equal(body.url, 'https://studio.example.invalid/model/v1/chat/completions')
  assert.equal(body.payload.model, 'demo')
  assert.equal(body.payload.thinking, undefined)
  assert.equal(body.payload.stream, false)
  assert.doesNotMatch(init.body, /test-only-do-not-send/)
})

test('不安全地址和无效问题在发起请求前拦截', async () => {
  for (const baseUrl of [
    'file:///tmp',
    'http://api.example.invalid',
    'http://localhost.example.invalid',
    'http://127.0.0.1.fake.invalid',
    'https://name:pw@example.invalid',
    'https://example.invalid/v1?secret=bad',
    'https://example.invalid#frag',
    'https://example.invalid?',
    'http://10.1.2.3:8080',
    'https://localhost\\bad',
  ])
    await assert.rejects(send({ ...config, baseUrl }), /地址|HTTPS/)
  await assert.rejects(send(deepseekDefaults), /API Key/)
  await assert.rejects(send({ ...config, apiKey: 'key\nbad' }), /格式/)
  await assert.rejects(send({ ...config, model: ' ' }), /模型/)
  await assert.rejects(send(config, []), /问题/)
  await assert.rejects(send(config, [{ role: 'user', content: '字'.repeat(4001) }]), /4000/)
  await assert.rejects(send(config, history, '字'.repeat(contextBudget)), /资料/)
  assert.equal(calls.length, 0)
})

test('拒绝重定向，分辨凭证、余额、频率和模型错误，不回显远端错误信息', async () => {
  for (const [status, expected] of [
    [302, /重定向/],
    [401, /API Key/],
    [402, /额度/],
    [404, /接口或模型/],
    [429, /频繁/],
    [503, /不可用/],
    [504, /超时/],
    [200, /有效的文本/],
  ]) {
    reply = () => new Response('敏感正文', { status })
    await assert.rejects(send(), (error) => {
      assert.match(error.message, expected)
      assert.doesNotMatch(error.message, /敏感正文|test-only/)
      return true
    })
  }
  reply = () => {
    throw Error('敏感正文')
  }
  await assert.rejects(send(), /连接失败/)
  reply = () => Response.json({ choices: [{ finish_reason: 'length', message: { content: '截断' } }] })
  await assert.rejects(send(), /输出上限/)
  reply = () => new Response('a'.repeat(2 * 1024 * 1024 + 1))
  await assert.rejects(send(), /过长/)
  reply = () => Response.json({ choices: [{ message: { content: config.apiKey } }] })
  await assert.rejects(send(), /有效的文本/)
  reply = () => Response.json({ error: '敏感错误', choices: [{ message: { content: '错误回显' } }] })
  await assert.rejects(send(), /有效的文本/)
})

test('取消和超时可中止请求，不透传取消原因，不重复调用', async (t) => {
  const ac = new AbortController()
  reply = (_, init) =>
    new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(Error('底层错误')), { once: true })
    })
  const pending = send(config, history, '', ac.signal)
  ac.abort('敏感原因')
  await assert.rejects(pending, { name: 'AbortError', message: '已取消请求。' })
  await assert.rejects(send(config, history, '', ac.signal), { name: 'AbortError' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.signal.aborted, true)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const delayed = send()
  t.mock.timers.tick(90000)
  await assert.rejects(delayed, /超过 90 秒/)
  assert.equal(calls.length, 2)
})

test('仅导入分行要点，去重并保留小数，最多 12 条', () => {
  const input = '# 标题\n建议：\n- [ ] 复核\n1. **对齐口径**\n• 复核\n（3）补资料\n3.50 倍\n---'
  assert.deepEqual(answerLines(input), ['复核', '对齐口径', '补资料', '3.50 倍'])
  assert.deepEqual(answerLines('**检查库存**\n* 无需操作'), ['检查库存', '无需操作'])
  assert.equal(answerLines(Array.from({ length: 14 }, (_, i) => '- 行' + i).join('\n')).length, 12)
})
