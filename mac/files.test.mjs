import assert from 'node:assert/strict'
import test from 'node:test'
import { downloadName, saveMacFile } from '../macFiles.ts'

test('Sanitize the complete filename and keep the original file extension', () => {
  assert.equal(downloadName('...', '.xmind'), '导图.xmind')
  const name = downloadName('鞋😀/春夏'.repeat(33), '-../闭店:复盘.xlsx')
  assert(!/[\\/:]/.test(name))
  assert(name.endsWith('.xlsx'))
  assert(Buffer.byteLength(name) <= 235)
})

test('Native bridge checks every chunk, handles cancellation and recovers after errors', async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'webkit')
  const replies = []
  const payload = Buffer.from('电商复盘'.repeat(130000))
  const file = new Blob([payload])
  const save = () => saveMacFile(file, '运营复盘.tmg.json', msg => replies.push(msg))
  let mode = 'cancel'
  const commands = []
  const chunks = []
  const port = {
    async postMessage(msg) {
      commands.push(msg.op)
      if (msg.op === 'begin') {
        if (mode === 'cancel') return 'cancel'
        assert.equal(msg.size, payload.length)
      }
      if (msg.op === 'chunk') {
        if (mode === 'error') throw Error('write failed')
        chunks.push(Buffer.from(msg.data, 'base64'))
      }
      return 'ok'
    }
  }
  Object.defineProperty(globalThis, 'webkit', {
    configurable:true, value:{ messageHandlers:{tmgSave:port} }
  })
  try {
    await save()
    assert.deepEqual(replies, [])
    assert.deepEqual(commands, ['begin'])
    mode='error'
    await save()
    assert.deepEqual(commands.slice(-3), ['begin','chunk','cancel'])
    assert.match(replies.at(-1),/未能写入/)
    mode='ok'
    await Promise.all([save(),save()])
    assert.match(replies.at(-2),/上一份/)
    assert.equal(replies.at(-1),'已保存文件')
    assert(chunks.length>2)
    assert.deepEqual(Buffer.concat(chunks),payload)
    assert.equal(commands.at(-1),'finish')
  } finally {
    if(old) Object.defineProperty(globalThis,'webkit',old)
    else delete globalThis.webkit
  }
})
