import assert from 'node:assert/strict'
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { zipSync, unzipSync } from 'fflate'

// 新增可公开的源码、测试或说明时在这里逐项登记，不扫描工作区或构建目录。
const extraFiles = [
  'macInput.ts',
  'macInput.test.mjs',
  'macFiles.ts',
  'mac/Chat.m',
  'mac/ChatFoundation.h',
  'mac/Desktop.h',
  'mac/Main.m',
  'mac/使用说明.txt',
  'mac/package.py',
  'mac/verify.py',
  'mac/chat.test.mjs',
  'mac/chat-native.test.mjs',
  'mac/preview.test.mjs',
  'mac/files.test.mjs',
  'mac/README.md',
  'FontPanel292.tsx',
  'fonts292.ts',
  'editor292.css',
  'editor292.test.mjs',
  'gesture292.css',
  'gesture292.test.mjs',
  'levels292.ts',
  'levels292.test.mjs',
  'FindPanel.tsx',
  'persistence291.test.mjs',
  'release291.test.mjs',
]
const sourceFiles = [
  '.gitignore',
  'README.md',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'pack.ps1',
  'build.mjs',
  'package-source.mjs',
  'package-source.test.mjs',
  'desktop/Program.cs',
  'desktop/ChatBridge.cs',
  'desktop/TmgMind2.csproj',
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
  ...[16, 32, 48, 64, 128, 256].map((size) => 'assets/icon-' + size + '.png'),
  'tests/search-fixture.json',
  'tests/shop-fixture.json',
  ...(
    'ai29.ts cache.ts commerce.ts controls.ts data.ts drag29.ts excel28.ts import25.ts layout.ts ' +
    'mapContext29.ts metrics.ts rich.ts workflow28.ts xmind.ts yz-controls.js yz-viz.js ' +
    'AIChat.tsx app.tsx AuthorLetter.tsx commerce-panel.tsx ImportDialog.tsx insights.tsx relation.tsx ' +
    'RichEditor.tsx shapes.tsx SheetTabs.tsx views.tsx WorkPanels.tsx workspace28.tsx ' +
    'ai29.css commerce.css editor29.css import28.css panels.css rich.css style.css workspace28.css yz-controls.css ' +
    'ai-large29.mjs ai-ui29.mjs ai29.test.mjs check-layout.mjs commerce-flow.mjs commerce.test.mjs ' +
    'drag29.test.mjs editor25.test.mjs excel28.test.mjs gestures.mjs import-ui28.mjs import25.test.mjs ' +
    'insights.test.mjs metrics.test.mjs regression29.test.mjs release-check.mjs rich.test.mjs sample28.mjs ' +
    'sheet.mjs test.mjs typography29.mjs workspace28.test.mjs'
  ).split(' '),
]
const contacts = ['assets/author-wechat.jpg', 'assets/author-account.png']
const root = import.meta.dirname
const optional = ['LICENSE.md', 'LICENSE.txt']
const exists = (name) => lstatSync(join(root, name), { throwIfNoEntry: false }) !== undefined

// 只报告文件、行号和类型，避免将可疑凭证写到日志。仍需人工核对业务数据和二进制素材。
const warnings = [
  ['本机路径', /\b[a-z]:[\\/]|\/(?:home|Users)\/[^/\s]+\//i],
  ['私钥', /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
  ['令牌', /\b(?:sk-[A-Za-z0-9_-]{18,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[\w-]{24,}|AKIA[A-Z0-9]{16})/],
  ['凭证', /\bBearer\s+[\w./+=-]{12,}|_authToken\s*=\s*\S+|https?:\/\/[^/'"\s:@]+:[^/'"\s@]+@/i],
  [
    '硬编码密钥',
    /\b(?:api[_-]?key|access[_-]?token|password|cookie|secret|authorization)['"]?\s*[:=]\s*['"\x60][^'"\x60\r\n]{8,}['"\x60]/i,
  ],
  ['手机号', /(?:^|[^\w])1[3-9]\d{9}(?!\w)/],
]
export function inspectText(file, source) {
  // 固定测试用例使用不可访问的示例地址和模拟值。
  if (file === 'ai29.test.mjs')
    source = source
      .replace('https://' + 'name:pw@example.invalid', '')
      .replace('test-only-do-not-send', '')
      .replace('key\\nbad', '')
  if (file === 'desktop/ChatBridge.cs') source = source.replaceAll('Bearer ' + 'offline-test', '')
  for (const [i, line] of source.split('\n').entries()) {
    for (const [label, pattern] of warnings) {
      if (pattern.test(line)) throw new Error(file + ' 第 ' + (i + 1) + ' 行疑似含' + label + '，请人工核查')
    }
  }
}

function readSource(file) {
  const parts = file.split('/')
  assert(
    parts.every((part) => part && part !== '.' && part !== '..' && !/[\\:]/.test(part)),
    '非法路径',
  )
  let path = root
  for (const part of parts) {
    path = join(path, part)
    assert(!lstatSync(path).isSymbolicLink(), '拒绝打包链接 ' + file)
  }
  assert(lstatSync(path).isFile(), '不是普通文件 ' + file)
  const data = readFileSync(path)
  const magic = file.endsWith('.png')
    ? '89504e470d0a1a0a'
    : file.endsWith('.jpg')
      ? 'ffd8ff'
      : file.endsWith('.ico')
        ? '00000100'
        : null
  if (magic)
    assert(data.subarray(0, magic.length / 2).toString('hex') === magic, '图片格式与扩展名不符 ' + file)
  else inspectText(file, new TextDecoder('utf-8', { fatal: true }).decode(data))
  return data
}

export function buildSource(withContact = contacts.some(exists)) {
  const files = [
    ...sourceFiles,
    ...extraFiles,
    ...optional.filter(exists),
    ...(withContact ? contacts : []),
  ].sort()
  assert.equal(new Set(files.map((f) => f.toLowerCase())).size, files.length, '白名单有重名文件')
  for (const f of files)
    assert(
      exists(f),
      '白名单文件缺失 ' + f + (contacts.includes(f) ? '，可使用 --no-contact 打包无二维码版本' : ''),
    )
  const data = new Map(files.map((file) => [file, readSource(file)]))
  const pkg = JSON.parse(data.get('package.json'))
  const lock = JSON.parse(data.get('package-lock.json'))
  const version = pkg.version.match(/^(\d+\.\d+\.\d+)(?:[-+][\w.+-]+)?$/)?.[1]
  assert(version, 'package.json 版本无效')
  assert.equal(lock.version, pkg.version, '锁文件版本与 package.json 不一致')
  for (const field of ['name', 'version', 'dependencies', 'devDependencies'])
    assert.deepEqual(lock.packages[''][field], pkg[field], '请核对锁文件 ' + field)
  for (const script of Object.values(pkg.scripts)) {
    for (const [, file] of script.matchAll(/\bnode\s+([\w./-]+\.[cm]?js)\b/g)) {
      assert(data.has(file), '白名单缺少脚本 ' + file)
    }
  }
  // The editor and its static imports currently all live at the package root.
  for (const [name, bytes] of data) {
    if (name.includes('/') || !/\.[cm]?[jt]sx?$/.test(name)) continue
    const modules = bytes.toString('utf8').matchAll(/\b(?:from|import)\s*['"]\.\/([\w./-]+)['"]/g)
    for (const [, ref] of modules) {
      assert(
        ['', '.ts', '.tsx', '.js', '.mjs'].some((ext) => data.has(ref + ext)),
        name + ' 引用未入包文件 ' + ref,
      )
    }
  }
  const folder = 'TmgMind-' + version
  const entries = Object.fromEntries(files.map((file) => [folder + '/' + file, data.get(file)]))
  // ZIP 时间采用本地年月日，写死同一日期可避免时区、文件修改时间和目录排序造成的差异。
  const bytes = zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) })
  const extracted = unzipSync(bytes)
  assert.deepEqual(Object.keys(extracted).sort(), Object.keys(entries), '解压后文件清单不一致')
  for (const [name, expected] of Object.entries(entries)) {
    assert(expected.equals(extracted[name]), '解压内容不一致 ' + name)
  }
  const name = folder + '-源码候选' + (withContact ? '' : '-无二维码') + '.zip'
  return { name, bytes, files }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const flags = process.argv.slice(2)
  assert(
    flags.every((f) => ['--check', '--no-contact'].includes(f)),
    '用法 node package-source.mjs [--check] [--no-contact]',
  )
  const withContact = !flags.includes('--no-contact') && contacts.some(exists)
  console.warn('仅生成本地候选包。随附自定义使用许可，禁止靠软件或改版收费，公开前请核对所有素材。')
  const { name, bytes, files } = buildSource(withContact)
  if (withContact) console.warn('包含指定的微信和公众号二维码。无二维码版本请加 --no-contact。')
  else console.warn('本次源码候选不含二维码。')
  if (!flags.includes('--check')) {
    const dir = join(root, '交付')
    mkdirSync(dir, { recursive: true })
    assert(!lstatSync(dir).isSymbolicLink(), '交付目录不能是链接')
    const output = join(dir, name)
    const staging = output + '.' + process.pid + '.tmp'
    writeFileSync(staging, bytes, { flag: 'wx' })
    assert(readFileSync(staging).equals(bytes), '写入字节与已校验内容不符')
    renameSync(staging, output)
  }
  console.log(
    flags.includes('--check') ? '内存校验通过' : '已生成',
    name,
    files.length,
    '个文件',
    bytes.length,
    '字节',
  )
}
