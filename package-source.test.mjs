import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { buildSource, inspectText } from './package-source.mjs'

test('源码 ZIP 可复现，保留说明与图标，剔除构建缓存、工作文档和可选联系素材', () => {
  const source = buildSource(false)
  assert(Buffer.from(buildSource(false).bytes).equals(source.bytes), '相同源码应生成相同的 ZIP 字节')
  for (const file of [
    'README.md',
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
    'package-lock.json',
    'desktop/logo.ico',
    'assets/cover.svg',
    'docs/guide.md',
    'docs/screenshots/home.png',
    'docs/screenshots/levels.png',
    'docs/screenshots/fonts.png',
    'docs/screenshots/excel.png',
    'docs/screenshots/promotion.png',
    'docs/screenshots/trend.png',
    'docs/screenshots/tasks.png',
    'docs/screenshots/layouts.png',
    'docs/screenshots/ai-plan.png',
    'package-source.mjs',
  ])
    assert(source.files.includes(file))
  assert(
    !source.files.some((f) =>
      /^(?:verify|dist|交付|node_modules|\.dotnet)\/|^assets\/author-|\.(?:xmind|tmg\.json|xlsx?|csv|log|env|dll|exe|zip)$/i.test(
        f,
      ),
    ),
  )
  const images = ['assets/author-account.png', 'assets/author-wechat.jpg']
  if (images.every((file) => existsSync(new URL(file, import.meta.url)))) {
    const full = buildSource()
    assert.notEqual(full.name, source.name)
    assert.deepEqual(
      full.files.filter((file) => !source.files.includes(file)),
      images,
    )
  } else if (images.every((file) => !existsSync(new URL(file, import.meta.url)))) {
    assert.equal(buildSource().name, source.name)
  }
})

test('敏感信息检查只报告位置和风险类型，不将内容打印到日志', () => {
  for (const value of [
    'sk-' + 'a'.repeat(25),
    'Bearer ' + 'b'.repeat(22),
    'C' + ':/Users/demo',
    'api' + 'Key: ' + JSON.stringify('abc'.repeat(8)),
    '-----BEGIN ' + 'PRIVATE KEY-----',
    '1' + '38' + '0'.repeat(8),
  ]) {
    assert.throws(
      () => inspectText('sample.js', '\n' + value),
      (e) => e.message.includes('sample.js 第 2 行') && !e.message.includes(value),
    )
  }
})
