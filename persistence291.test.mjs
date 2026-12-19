import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { seed, topic } from './data.ts'
import { exportMap, importMap, sheetsOf } from './xmind.ts'

function sample() {
  const first = { root: topic('甲'), title: '第一页', sid: 's1', index: 0, k: 1, links: [] }
  const children = [topic('红'), topic('黄'), topic('蓝')]
  const root = topic('乙', children)
  root.boundaries = [{ title: '原分组', ids: [children[0].id, children[2].id] }]
  children.push({ ...topic('局部概要'), summary: '概要', summaryRange: '(1, 2)' })
  children[0].jump = first.root.id
  return { ...seed(-1), root, title: '第二页', sid: 's2', index: 1, pages: [first] }
}

function verify(doc) {
  const pages = sheetsOf(doc)
  assert.deepEqual(
    pages.map((p) => p.title),
    ['第一页', '第二页'],
  )
  assert.equal(doc.title, '第二页')
  const [red, , blue, summary] = doc.root.c
  assert.equal(red.jump, pages[0].root.id)
  assert.deepEqual(doc.root.boundaries, [{ title: '原分组', ids: [red.id, blue.id] }])
  assert.equal(summary.summaryRange, '(1,2)')
}

test('XMind JSON 保留活动画布、跨画布跳转、分组成员和概要区间', async () => {
  const sampleDoc = sample()
  const docBlob = exportMap(sampleDoc)
  const files = unzipSync(new Uint8Array(await docBlob.arrayBuffer()))
  const meta = JSON.parse(strFromU8(files['metadata.json']))
  assert.equal(meta.activeSheetId, 's2')
  verify(await importMap(new File([docBlob], 'sample.xmind')))

  // Valid external changes to the bounding range must override stale extension data.
  const sheets = JSON.parse(strFromU8(files['content.json']))
  sheets[1].rootTopic.boundaries[0].range = '(1,2)'
  files['content.json'] = strToU8(JSON.stringify(sheets))
  const read = () => importMap(new File([zipSync(files)], 'sample.xmind'))
  const adjusted = await read()
  assert.deepEqual(
    adjusted.root.boundaries[0].ids,
    adjusted.root.c.slice(1, 3).map((c) => c.id),
  )
  for (const raw of ['{', '{}', '{"activeSheetId":"missing"}']) {
    files['metadata.json'] = strToU8(raw)
    assert.equal((await read()).sid, 's1')
  }
  delete files['metadata.json']
  assert.equal((await read()).sid, 's1')
  sampleDoc.sid = 's1'
  const duplicate = await importMap(new File([exportMap(sampleDoc)], 'duplicate-id.xmind'))
  assert.notEqual(duplicate.sid, duplicate.pages[0].sid)
  verify(duplicate)
})

test('4100 个带图片和附件的主题导出后可重开，最后一个主题的资源完整', async () => {
  const doc = seed(-1)
  const pic =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABAQMAAAAl21bKAAAAA1BMVEUAAACnej3aAAAACklEQVQI12NgAAAAAgAB4iG8MwAAAABJRU5ErkJggg=='
  doc.root.c = Array.from({ length: 4100 }, (_, i) => ({
    ...topic('图文主题 ' + i),
    pic,
    pw: 75,
    ratio: 1,
    attachment: { name: '资料' + i + '.txt', data: 'YQ==' },
  }))
  const reopened = await importMap(new File([exportMap(doc)], 'media.xmind'))
  assert.equal(reopened.root.c.length, 4100)
  assert.equal(reopened.root.c.at(-1).pic, pic)
  assert.deepEqual(reopened.root.c.at(-1).attachment, doc.root.c.at(-1).attachment)
})

test('XMind XML 与大文件缓存往返，检查缺失标记、交错和失败写入', async () => {
  const js = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: [
        "import { connect, persist, readCache, storageKey } from './cache.ts'",
        "import { exportMap, importMap } from './xmind.ts'",
        'window.fixture={ connect, persist, readCache, storageKey, exportMap, importMap }',
      ].join('\n'),
    },
    bundle: true,
    write: false,
  })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const url = 'https://persistence.test/'
    await page.route('**/*', (r) =>
      r.request().url() === url
        ? r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><meta charset="utf-8">' })
        : r.abort(),
    )
    const start = async () => {
      await page.goto(url)
      await page.addScriptTag({ content: js.outputFiles[0].text })
      await page.evaluate(() => window.fixture.connect())
    }
    await start()
    const reopened = await page.evaluate(async (doc) => {
      const { exportMap, importMap } = window.fixture
      return importMap(new File([exportMap(doc, true)], 'legacy.xmind'))
    }, sample())
    verify(reopened)
    const checks = await page.evaluate(async () => {
      const { readCache, persist, storageKey: k } = window.fixture
      const big = { title: '新版本', note: '大'.repeat(1_650_000) }
      const small = { title: '小版本' }
      const first = await readCache(k)
      localStorage.setItem(k, 'indexed')
      let missing = false
      try {
        await readCache(k)
      } catch {
        missing = true
      }
      const retained = localStorage.getItem(k) === 'indexed'
      await Promise.all([persist(k, big), persist(k, small)])
      const latest = (await readCache(k)).title
      // A value with an uncloneable member mimics a failed database write.
      const writes = await Promise.allSettled([persist(k, big), persist(k, { ...big, invalid: () => {} })])
      return {
        first,
        missing,
        retained,
        latest,
        writes: writes.map((w) => w.status),
        marker: localStorage.getItem(k) === 'indexed',
      }
    })
    assert.equal(checks.first, undefined)
    assert.equal(checks.missing, true)
    assert.equal(checks.retained, true)
    assert.equal(checks.latest, '小版本')
    assert.deepEqual(checks.writes, ['fulfilled', 'rejected'])
    assert.equal(checks.marker, true)
    await start()
    const after = await page.evaluate(async () => {
      const { readCache, storageKey } = window.fixture
      const doc = await readCache(storageKey)
      return [doc.title, doc.note.length]
    })
    assert.deepEqual(after, ['新版本', 1_650_000])
  } finally {
    await browser.close()
  }
})
