// No API keys or network requests. Emulate only WKScriptMessageHandlerWithReply.
import assert from 'node:assert/strict'
import test from 'node:test'
import { askAI, deepseekDefaults, requestPreview } from '../ai29.ts'

const key = 'fixture-for-mac-only'
const config = { ...deepseekDefaults, apiKey: key }
const history = [{ role: 'user', content: '如何检查？' }]
const send = (cfg = config, signal = new AbortController().signal) => askAI(cfg, history, '演示节点', signal)
const saved = new Map(
  ['__TMG_MAC__', 'webkit', 'fetch'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]),
)
let calls, requests, respond

test.beforeEach(() => {
  calls = []
  requests = 0
  respond = async () => ({ status: 200, content: '  模拟回复  ' })
  globalThis.__TMG_MAC__ = true
  globalThis.webkit = {
    messageHandlers: {
      tmgChat: {
        postMessage(message) {
          calls.push(message)
          return respond(message)
        },
      },
    },
  }
  globalThis.fetch = async () => {
    requests++
    throw Error('unexpected fetch')
  }
})
test.afterEach(() => {
  for (const [k, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, k, descriptor)
    else delete globalThis[k]
  }
  assert.equal(requests, 0)
})

test('Mac 消息只通过原生桥传入，预览与模型消息一致，凭据不写入正文', async () => {
  assert.equal(await send(), '模拟回复')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].key, key)
  const { envelope } = calls[0]
  assert.ok(!envelope.includes(key))
  const { url, payload } = JSON.parse(envelope)
  assert.equal(url, 'https://api.deepseek.com/chat/completions')
  assert.equal(payload.model, config.model)
  assert.deepEqual(payload.messages, requestPreview(config, history, '演示节点').messages)
  assert.deepEqual(payload.thinking, { type: 'disabled' })
  assert.equal(payload.stream, false)
})

test('自定义模型与本机回环接口按预览发送，非法地址和密钥在桥接前拦截', async () => {
  for (const baseUrl of [
    'http://127.0.0.1:11434/v1',
    'http://[::1]:1234/v1',
    'http://localhost:8080/v1',
    'https://example.invalid/v1',
  ]) {
    const apiKey = baseUrl.startsWith('https:') ? key : ''
    await send({ baseUrl, apiKey, model: 'local/model' })
    const msg = calls.at(-1)
    const { url, payload } = JSON.parse(msg.envelope)
    assert.equal(msg.key, apiKey)
    assert.equal(url, baseUrl + '/chat/completions')
    assert.equal(payload.thinking, undefined)
    assert.equal(payload.model, 'local/model')
  }
  await assert.rejects(send({ ...config, baseUrl: 'http://localhost.example.invalid' }), /HTTPS/)
  await assert.rejects(send({ ...config, baseUrl: 'https://example.invalid/v1?q=abc' }), /地址/)
  await assert.rejects(send({ ...config, apiKey: 'a\nb' }), /格式/)
  await assert.rejects(send(deepseekDefaults), /API Key/)
  assert.equal(calls.length, 4)
})

test('原生桥丢失、返回异常或拒绝时不重发，不回显服务异常正文', async () => {
  for (const [reply, message] of [
    [{ status: 401, content: key }, /API Key/],
    [{ status: 302, content: key }, /重定向/],
    [{ status: 504, content: key }, /超时/],
    [{ status: 200, reason: 'length', content: '部分' }, /上限/],
    [{ status: 200, reason: 'content_filter' }, /调整问题/],
    [{ status: 200, content: key }, /有效的文本/],
    [{ status: 200, content: '字'.repeat(12001) }, /过长/],
    [undefined, /不可用/],
  ]) {
    respond = async () => reply
    await assert.rejects(send(), (error) => {
      assert.ok(!error.message.includes(key))
      assert.match(error.message, message)
      return true
    })
  }
  respond = async () => {
    throw Error(key)
  }
  await assert.rejects(
    send(),
    (error) => !error.message.includes(key) && /连接模型服务失败/.test(error.message),
  )
  delete globalThis.webkit
  await assert.rejects(send(), /连接未就绪/)
})

test('停止时只取消对应请求，晚到的回答被丢弃，后续对话可继续', async () => {
  const controller = new AbortController()
  let complete
  const success = respond
  respond = ({ cancel }) =>
    cancel
      ? success()
      : new Promise((resolve) => {
          complete = resolve
        })
  const pending = send(config, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(calls[0].id)
  assert.deepEqual(calls[1], { cancel: calls[0].id })
  await assert.rejects(send(config, controller.signal), { name: 'AbortError' })
  complete({ status: 200, content: '已取消' })
  respond = success
  assert.equal(await send(), '模拟回复')
  assert.notEqual(calls[0].id, calls[2].id)
  assert.equal(calls.length, 3)
})

test('超时后立即取消原生任务，即使页面关闭也不会泄露底层错误', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  respond = ({ cancel }) => {
    if (cancel) throw Error(key)
    return new Promise(() => {})
  }
  const pending = send()
  t.mock.timers.tick(90000)
  await assert.rejects(pending, /超过 90 秒/)
  assert.deepEqual(calls[1], { cancel: calls[0].id })
  assert.equal(calls.length, 2)
})
