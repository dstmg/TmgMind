import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'

// Each case uses a separate empty browser context and synthetic data only.
const url = pathToFileURL(resolve(process.argv[2] || 'dist/index.html')).href
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const failures = []
async function run(label, fn) {
  const p = await browser.newPage({ viewport: { width: 1680, height: 980 }, acceptDownloads: true })
  const errors = []
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('Unexpected network request')
  })
  try {
    await p.goto(url)
    await p.waitForFunction(() => document.querySelectorAll('[data-node]').length === 17)
    await settle(p)
    const d = await read(p)
    assert.equal(d.root.t, '新品上市计划')
    await fn(p, d)
    await settle(p)
    assert.deepEqual(errors, [])
    console.log('PASS', label)
  } catch (e) {
    failures.push(label)
    console.error('FAIL', label, e.stack, errors)
  } finally {
    await p.close()
  }
}
function settle(p) {
  return p.evaluate(
    () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(true)))),
  )
}
async function read(p) {
  await settle(p)
  return p.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
}
function node(p, id) {
  return p.locator('.drawing [data-node="' + id + '"]')
}
function row(p, id) {
  return p.locator('.ol-list input[data-row="' + id + '"]')
}
function tool(p, name) {
  return p.locator('.tools').getByText(name, { exact: true })
}
function nav(p, name) {
  return p.locator('nav button').filter({ hasText: name })
}
async function drag(p, from, to) {
  await p.mouse.move(...from)
  await p.mouse.down()
  await p.mouse.move(...to, { steps: 12 })
  await p.mouse.up()
  await settle(p)
}
async function assertFocus(p, id) {
  await p.waitForFunction((key) => document.activeElement?.getAttribute('data-row') === key, id)
}
async function readDownload(dl) {
  const chunks = []
  for await (const chunk of await dl.createReadStream()) chunks.push(chunk)
  return Buffer.concat(chunks)
}
async function load(p, name, buffer) {
  await p.locator('input[accept*=xmind]').setInputFiles({
    name,
    buffer,
    mimeType: name.endsWith('.json') ? 'application/json' : 'application/octet-stream',
  })
  await p.waitForFunction(() => document.querySelector('.name strong')?.innerText === '回归样例')
  await settle(p)
}
function titles(n) {
  return n.c.map((c) => c.t)
}
try {
  await run('collapsible left commerce panel', async (p) => {
    const commerce = nav(p, /电商/)
    assert.equal(await commerce.count(), 1)
    assert.equal(await commerce.getAttribute('aria-pressed'), 'true')
    const before = await p.locator('.canvas').boundingBox()
    assert(await p.locator('aside.left').isVisible())
    await commerce.click()
    await settle(p)
    assert.equal(await p.locator('aside.left').isVisible(), false)
    assert.equal(await commerce.getAttribute('aria-pressed'), 'false')
    assert((await p.locator('.canvas').boundingBox()).width > before.width + 150)
    await commerce.click()
    await p.locator('aside.left').waitFor()
    await settle(p)
    assert.equal(await commerce.getAttribute('aria-pressed'), 'true')
    assert.equal((await p.locator('.canvas').boundingBox()).width, before.width)
  })
  await run('outline title, sibling, indent, outdent, child, focus and canvas sync', async (p, d) => {
    await nav(p, /大纲/).click()
    const first = d.root.c[0].c[0],
      second = d.root.c[0].c[1]
    assert.equal(await p.locator('.ol-list input[data-row]').count(), 17)
    await row(p, first.id).fill('调研方向')
    await row(p, first.id).press('Enter')
    let branch = (await read(p)).root.c[0]
    assert.equal(branch.c.length, 4)
    assert.equal(branch.c[0].t, '调研方向')
    assert.equal(branch.c[2].id, second.id)
    assert.equal(await node(p, first.id).getByText('调研方向', { exact: true }).count(), 1)
    const fresh = branch.c[1].id
    await assertFocus(p, fresh)
    await row(p, fresh).fill('样例续行')
    await row(p, fresh).press('Tab')
    branch = (await read(p)).root.c[0]
    assert.equal(branch.c.length, 3)
    assert.equal(branch.c[0].c[0].id, fresh)
    assert.equal(branch.c[0].c[0].t, '样例续行')
    await assertFocus(p, fresh)
    await row(p, fresh).press('Shift+Tab')
    branch = (await read(p)).root.c[0]
    assert.equal(branch.c[0].c.length, 0)
    assert.equal(branch.c[1].id, fresh)
    assert.equal(branch.c[2].id, second.id)
    await assertFocus(p, fresh)
    await row(p, fresh).press('Control+Enter')
    const child = (await read(p)).root.c[0].c[1].c[0]
    assert(child.id)
    await assertFocus(p, child.id)
    await row(p, child.id).fill('子主题验证')
    await row(p, child.id).blur()
    assert.equal((await read(p)).root.c[0].c[1].c[0].t, '子主题验证')
    await p.keyboard.press('Control+0')
    await settle(p)
    await node(p, child.id).getByText('子主题验证', { exact: true }).dblclick()
    await p.locator('.rich-editor .edit').fill('从画布修改')
    await p.locator('.rich-editor .edit').press('Enter')
    assert.equal(await row(p, child.id).inputValue(), '从画布修改')
    await row(p, child.id).fill('取消修改')
    await row(p, child.id).press('Escape')
    assert.equal((await read(p)).root.c[0].c[1].c[0].t, '从画布修改')
  })
  await run('tasks, priority, owner, due, progress, filters, restore', async (p, d) => {
    const leaf = d.root.c[0].c[0]
    await node(p, leaf.id).click()
    await nav(p, /任务/).click()
    const fields = p.locator('.task-fields')
    await fields.getByText('将此节点设为任务', { exact: true }).click()
    await fields.locator('select').click()
    await p.locator('.yz-pop').getByRole('option', { name: '高', exact: true }).click()
    assert.equal((await read(p)).root.c[0].c[0].priority, 1)
    const owner = fields.getByLabel('负责人')
    await owner.fill('负责人示例')
    await owner.press('Enter')
    const due = fields.locator('input[type=date]')
    await due.fill('2020-01-01')
    await due.click()
    await p.locator('.yz-calendar').getByRole('button', { name: '2020-01-02', exact: true }).click()
    assert.equal((await read(p)).root.c[0].c[0].due, '2020-01-02')
    await fields.locator('input[type=range]').press('ArrowRight')
    let after = (await read(p)).root.c[0].c[0]
    assert.equal(after.task, false)
    assert.equal(after.priority, 1)
    assert.equal(after.owner, '负责人示例')
    assert.equal(after.due, '2020-01-02')
    assert.equal(after.progress, 5)
    const filter = (s) => p.locator('.task-filters').getByText(s, { exact: true }).click()
    const rows = p.locator('.task-line')
    await filter('已逾期')
    assert.equal(await rows.count(), 1)
    assert.equal(await rows.locator('strong').innerText(), leaf.t)
    await p.locator('.task-find').fill('无此姓名')
    assert.equal(await rows.count(), 0)
    await p.locator('.task-find').fill('负责人示例')
    assert.equal(await rows.count(), 1)
    await fields.getByText('标记完成', { exact: true }).click()
    after = (await read(p)).root.c[0].c[0]
    assert(after.task)
    assert.equal(after.progress, 100)
    assert.equal(await rows.count(), 0)
    await filter('已完成')
    assert.equal(await rows.count(), 1)
    // Clicking removes the task row from this filter immediately; verify both sides of that transition.
    assert.equal(await rows.getByRole('checkbox').isChecked(), true)
    await rows.getByRole('checkbox').click()
    assert.equal(await rows.count(), 0)
    await filter('未完成')
    assert.equal(await rows.count(), 1)
    assert.equal(await rows.getByRole('checkbox').isChecked(), false)
    assert.equal((await read(p)).root.c[0].c[0].task, false)
    await p.reload()
    await node(p, leaf.id).waitFor()
    after = (await read(p)).root.c[0].c[0]
    assert.equal(after.task, false)
    assert.equal(after.progress, 0)
    assert.equal(after.priority, 1)
    assert.equal(after.owner, '负责人示例')
    assert.equal(after.due, '2020-01-02')
  })
  await run('Shift marquee selects exactly two without panning', async (p, d) => {
    const [a, b] = d.root.c[0].c
    const boxes = await Promise.all([a, b].map((n) => node(p, n.id).locator('.halo').boundingBox()))
    const start = [Math.min(...boxes.map((z) => z.x)) - 6, Math.min(...boxes.map((z) => z.y)) - 6]
    const end = [
      Math.max(...boxes.map((z) => z.x + z.width)) + 6,
      Math.max(...boxes.map((z) => z.y + z.height)) + 6,
    ]
    const before = await node(p, d.root.id).boundingBox()
    assert(
      await p.evaluate(
        ([x, y]) =>
          document.elementFromPoint(x, y)?.closest('.drawing') != null &&
          !document.elementFromPoint(x, y)?.closest('[data-node]'),
        start,
      ),
    )
    await p.keyboard.down('Shift')
    try {
      await drag(p, start, end)
    } finally {
      await p.keyboard.up('Shift')
    }
    const selected = await p
      .locator('[data-node] .halo[opacity="1"]')
      .evaluateAll((list) => list.map((n) => n.parentElement.dataset.node))
    assert.deepEqual(selected.sort(), [a.id, b.id].sort())
    assert.deepEqual(await node(p, d.root.id).boundingBox(), before)
    await tool(p, '外框').click()
    await p.locator('.dialog textarea').fill('框选分组')
    await p.locator('.dialog').getByText('完成', { exact: true }).click()
    assert.deepEqual((await read(p)).root.c[0].boundaries[0], { title: '框选分组', ids: [a.id, b.id] })
  })
  await run('precise sibling insert before and after; branch focus and return', async (p, d) => {
    const [a, b, c] = d.root.c[0].c
    async function reorder(source, target, ratio) {
      const s = await node(p, source.id).locator('.halo').boundingBox()
      const t = await node(p, target.id).locator('.halo').boundingBox()
      const dest = [t.x + t.width / 2, t.y + t.height * ratio]
      assert.equal(
        await p.evaluate(
          ([x, y]) => document.elementFromPoint(x, y)?.closest('[data-node]')?.getAttribute('data-node'),
          dest,
        ),
        target.id,
      )
      await drag(p, [s.x + s.width / 2, s.y + s.height / 2], dest)
    }
    await reorder(c, a, 0.15)
    assert.deepEqual(titles((await read(p)).root.c[0]), [c.t, a.t, b.t])
    await reorder(c, b, 0.85)
    assert.deepEqual(titles((await read(p)).root.c[0]), [a.t, b.t, c.t])
    const beforeZoom = (await read(p)).root
    assert.deepEqual(beforeZoom.c[0].c, d.root.c[0].c)
    await node(p, d.root.c[0].id).click()
    await tool(p, '更多').click()
    await tool(p, '聚焦此分支').click()
    await settle(p)
    assert.deepEqual(
      (await p.locator('.drawing [data-node]').evaluateAll((list) => list.map((n) => n.dataset.node))).sort(),
      [d.root.c[0].id, a.id, b.id, c.id].sort(),
    )
    await p.getByText('返回整图 · ' + d.root.c[0].t, { exact: true }).click()
    await settle(p)
    assert.equal(await p.locator('.drawing [data-node]').count(), 17)
    assert.deepEqual((await read(p)).root, beforeZoom)
  })
  await run(
    'partial formatting, relation, URL plus attachment, XML and JSON file round trips',
    async (p, d) => {
      d.root.t = '回归样例'
      const [a, b] = d.root.c
      const leaf = a.c[1]
      Object.assign(a, {
        product: { platform: '模拟', sku: '00021', price: 0, sales: 334 },
        url: 'https://example.org/p/00021?size=0&src=demo',
        attachment: { name: '样例报价.txt', data: Buffer.from('演示报价 0 元\n第二行').toString('base64') },
        owner: '运营示例',
        due: '2030-10-10',
        priority: 3,
        task: false,
        progress: 55,
      })
      await load(p, 'case.tmg.json', Buffer.from(JSON.stringify(d)))
      const current = await read(p)
      assert.deepEqual(current.root.c[0].attachment, a.attachment)
      assert.equal(current.root.c[0].url, a.url)
      await node(p, leaf.id).getByText(leaf.t, { exact: true }).dblclick()
      const input = p.locator('.rich-editor textarea.edit')
      await input.press('Control+Home')
      await input.press('Shift+ArrowRight')
      await input.press('Shift+ArrowRight')
      await input.press('Control+b')
      await p.locator('.rich-tools').getByTitle('选区字号').selectOption('24')
      await p.locator('.rich-tools').getByTitle('选区颜色 #D83A50').click()
      await input.press('Enter')
      const expected = [{ start: 0, end: 2, bold: true, ink: '#D83A50', size: 24 }]
      assert.deepEqual((await read(p)).root.c[0].c[1].runs, expected)
      assert.equal(await node(p, leaf.id).locator('tspan[fill="#D83A50"]').textContent(), '竞品')
      await p.keyboard.press('Escape')
      await tool(p, '关联线').click()
      await node(p, a.id).getByText(a.t, { exact: true }).click()
      await node(p, b.id).getByText(b.t, { exact: true }).click()
      const path = p.locator('[data-rel] path.hit')
      const hit = await path.evaluate((el) => {
        const v = el.getPointAtLength(el.getTotalLength() / 2).matrixTransform(el.getScreenCTM())
        return [v.x, v.y]
      })
      await p.mouse.click(...hit)
      await p.getByPlaceholder('关联线名称').fill('样例关联')
      await p.locator('.relbar').getByTitle('完成').click()
      const saved = await read(p)
      assert.deepEqual(saved.links[0].slice(0, 2), [a.id, b.id])
      assert.equal(saved.links[0][2].title, '样例关联')
      for (const [label, format] of [
        ['XMind 导图', 'json'],
        ['XMind 8 兼容版', 'xml'],
      ]) {
        await p.locator('.exports').getByText('导出', { exact: true }).click()
        const dl = p.waitForEvent('download')
        await p.locator('.exports').getByText(label, { exact: true }).click()
        const data = await readDownload(await dl)
        const zip = unzipSync(data)
        assert(zip['content.' + format]?.length > 0)
        await p.locator('.logo').click()
        await p.locator('.file').getByText('新建空白导图', { exact: true }).click()
        assert.equal((await read(p)).root.c.length, 0)
        await load(p, 'case-' + format + '.xmind', data)
        const after = await read(p)
        assert.equal(after.format, format)
        assert.equal(after.root.c.length, 4)
        const entry = after.root.c[0]
        assert.equal(entry.id, a.id)
        for (const key of ['url', 'attachment', 'product', 'owner', 'due', 'priority', 'task', 'progress'])
          assert.deepEqual(entry[key], a[key], key)
        assert.deepEqual(entry.c[1].runs, expected)
        assert.deepEqual(after.links, saved.links)
        assert.equal(await p.locator('[data-rel] text').textContent(), '样例关联')
      }
    },
  )
} finally {
  await browser.close()
}
assert.deepEqual(failures, [])
