import { gunzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version
const name = 'TmgMind-' + version
const legacyRoot = process.argv[2] === '--legacy-root' ? process.argv[3] : undefined
if (process.argv.length > 2 && (!legacyRoot || !fs.statSync(legacyRoot).isDirectory())) {
  throw new Error('Usage: node release-check.mjs [--legacy-root <previous-release-directory>]')
}
const zip = unzipSync(fs.readFileSync('交付/' + name + '-Windows-x64-预览版.zip'))
const expected = [
  'TmgMind2.exe',
  'Microsoft.Web.WebView2.Core.dll',
  'Microsoft.Web.WebView2.WinForms.dll',
  'WebView2Loader.dll',
  'WebView2-LICENSE.txt',
  'WebView2-NOTICE.txt',
  'THIRD_PARTY_NOTICES.md',
  'LICENSE',
  '使用说明.txt',
].map((file) => name + '/' + file)
assert.deepEqual(Object.keys(zip).sort(), expected.sort(), 'Unexpected or missing portable package entries')
for (const [file, bytes] of Object.entries(zip)) {
  assert(
    bytes.length > 20 && Buffer.from(bytes).equals(fs.readFileSync('交付/' + file)),
    'Wrong bytes: ' + file,
  )
}
const release = '交付/电商腿毛哥-思维导图' + version + '.html'
const html = fs.readFileSync(release)
assert(html.equals(fs.readFileSync('dist/index.html')), 'Offline release does not match the browser build')
const exe = Buffer.from(zip[name + '/TmgMind2.exe'])
const compressed = fs.readFileSync('dist/index.html.gz')
assert(gunzipSync(compressed).equals(html), 'Desktop resource must expand exactly to the offline HTML')
assert(
  exe.includes(compressed) && !exe.includes(html),
  'Desktop compressed resource mismatch or redundant uncompressed copy',
)
for (const profile of ['Profile29', 'SelfTest29']) {
  assert(exe.includes(Buffer.from(profile, 'utf16le')), 'Wrong desktop cache version: ' + profile)
}
const smokeResult = fs.readFileSync('verify/desktop-test.txt', 'utf8')
assert(
  smokeResult.includes('build=' + version + ' ') &&
    fs.statSync('verify/desktop-test.txt').mtimeMs >= fs.statSync('交付/' + name + '/TmgMind2.exe').mtimeMs,
  'Run --smoke again after rebuilding',
)
assert(smokeResult.includes('ChatMock=OK'), 'Run the desktop --smoke test with the offline AI transport')
assert(
  exe.includes(Buffer.from('https://editor.tmgmind.invalid/api/chat', 'utf16le')),
  'Missing desktop chat route',
)
const readme = fs.readFileSync('README.md', 'utf8')
assert(/assets\/icon-\d+\.png/.test(readme), 'README missing app icon')
const ico = fs.readFileSync('desktop/logo.ico')
const sizes = [16, 32, 48, 64, 128, 256]
assert.equal(ico.readUInt16LE(2), 1)
assert.equal(ico.readUInt16LE(4), sizes.length)
for (const [i, size] of sizes.entries()) {
  const png = fs.readFileSync('assets/icon-' + size + '.png')
  const pos = 6 + i * 16
  const offset = ico.readUInt32LE(pos + 12)
  assert.equal(ico[pos] || 256, size)
  assert.equal(ico[pos + 1] || 256, size)
  assert.equal(png.readUInt32BE(16), size)
  assert.equal(png.readUInt32BE(20), size)
  assert(ico.subarray(offset, offset + ico.readUInt32LE(pos + 8)).equals(png), 'ICO frame differs: ' + size)
  assert(exe.includes(png), 'Desktop icon missing: ' + size)
}
const projectLicense = fs.readFileSync('LICENSE')
assert(Buffer.from(zip[name + '/LICENSE']).equals(projectLicense), 'Project license missing from release')
assert(html.includes('不得靠软件本身或改版收费'), 'License missing from the embedded page')
const notices = fs.readFileSync('THIRD_PARTY_NOTICES.md')
assert(Buffer.from(zip[name + '/THIRD_PARTY_NOTICES.md']).equals(notices))
assert(html.includes('Copyright (c) 2026 青墨同学'), 'Missing Mozhi attribution')
for (const pkg of ['react', 'react-dom', 'scheduler', 'lucide-react', 'fflate']) {
  const license = fs
    .readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8')
    .trim()
    .replaceAll('--', '—')
  assert(html.includes(license), 'Missing HTML license: ' + pkg)
}
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('unexpected request')
  })
  await p.route(/^https?:/, (route) => route.abort())
  await p.goto(pathToFileURL(resolve(release)).href)
  assert((await p.title()).includes(version), 'Wrong page version')
  assert.equal(
    await p.locator('link[rel="icon"]').first().getAttribute('href'),
    'data:image/png;base64,' + fs.readFileSync('assets/icon-32.png').toString('base64'),
    'Missing or wrong favicon',
  )
  await p.waitForSelector('[data-node]')
  const opened = async (path) => {
    await p.locator('.logo').click()
    await p.getByText('新建空白导图', { exact: true }).first().click()
    const chosen = p.waitForEvent('filechooser')
    await p.keyboard.press('Control+o')
    await (await chosen).setFiles(path)
    await p.waitForFunction(
      () =>
        document.querySelectorAll('[data-node]').length === 17 &&
        JSON.parse(localStorage.getItem('tmgmind-2.9'))?.root?.t === '新品上市计划',
    )
    return p.evaluate(() => JSON.parse(window.localStorage.getItem('tmgmind-2.9')))
  }
  const example = 'verify/新品上市计划.tmg.json'
  assert.deepEqual((await opened(example)).root, JSON.parse(fs.readFileSync(example, 'utf8')).root)
  for (const prev of legacyRoot ? ['2.0', '2.1', '2.5', '2.8'] : []) {
    const legacy = resolve(legacyRoot, 'TmgMind-' + prev, 'verify/新品上市计划.tmg.json')
    if (!fs.existsSync(legacy)) continue
    assert.deepEqual((await opened(legacy)).root, JSON.parse(fs.readFileSync(legacy, 'utf8')).root)
    console.log('Old editable sample checked', prev)
  }
  const smoke = await opened('verify/desktop-smoke.xmind')
  assert.equal(smoke.root.t, '新品上市计划')
  assert.equal(smoke.root.c.length, 4)
  for (const suffix of legacyRoot ? ['.tmg.json', '.xmind'] : []) {
    const oldExample = resolve(legacyRoot, '电商导图示例/通勤保温杯·运营复盘（模拟）')
    if (!fs.existsSync(oldExample + suffix)) continue
    await p.locator('.logo').click()
    await p.getByText('新建空白导图', { exact: true }).first().click()
    const chosen = p.waitForEvent('filechooser')
    await p.keyboard.press('Control+o')
    await (await chosen).setFiles(oldExample + suffix)
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('tmgmind-2.9'))?.pages?.length === 2)
    const old = await p.evaluate(() => JSON.parse(localStorage.getItem('tmgmind-2.9')))
    assert.deepEqual(
      [old, ...old.pages].map((d) => d.root.t).sort(),
      ['通勤杯 · 买家三问', '通勤杯竞品对照', '总投产比 3.50'].sort(),
    )
    console.log('Previous 3-sheet simulated store example OK', suffix)
  }
  await p.locator('[data-node]').first().click()
  const dl = p.waitForEvent('download')
  await p.keyboard.press('Control+Shift+s')
  assert((await dl).suggestedFilename().endsWith('.xmind'))
  const visual = await p.evaluate(
    async (files) => {
      const result = []
      for (const src of files) {
        const im = new Image()
        im.src = src
        await im.decode()
        const cv = document.createElement('canvas')
        const ctx = cv.getContext('2d')
        ctx.drawImage(im, 0, 0)
        result.push([im.width, im.height, ctx.getImageData(0, 0, 1, 1).data[3]])
      }
      return result
    },
    ['.png', '-透明底.png', '.jpg', '.webp', '.svg'].map(
      (x) =>
        'data:image/' +
        ({ '.jpg': 'jpeg', '.webp': 'webp', '.svg': 'svg+xml' }[x] || 'png') +
        ';base64,' +
        fs.readFileSync('verify/新品上市计划' + x).toString('base64'),
    ),
  )
  assert(visual.every(([w, h]) => w > 50 && h > 50))
  assert.equal(visual[0][2], 255)
  assert.equal(visual[1][2], 0)
  assert.deepEqual(errors, [])
  console.log(
    'ZIP, desktop resources, six icons, notices, offline build, editable copy, XMind and five image exports passed',
    visual,
  )
} finally {
  await browser.close()
}
