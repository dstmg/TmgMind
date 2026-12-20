import { gzipSync } from 'node:zlib'
import { build, transform } from 'esbuild'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const control = await transform(readFileSync('yz-controls.js', 'utf8') + '\nwindow.YzControls=YzControls;', {
  minify: true,
  charset: 'utf8',
  target: 'chrome110',
  format: 'iife',
})
const viz = await transform(readFileSync('yz-viz.js', 'utf8'), {
  target: 'chrome110',
  minify: true,
  charset: 'utf8',
  format: 'iife',
})
function contactImage(stem) {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
    const file = 'assets/' + stem + '.' + ext
    if (!existsSync(file)) continue
    const image = readFileSync(file)
    if (image.length > 1024 * 1024) throw new Error('Contact image exceeds 1 MiB: ' + file)
    return 'data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + image.toString('base64')
  }
  return ''
}
const r = await build({
  entryPoints: ['app.tsx'],
  bundle: true,
  minify: true,
  charset: 'utf8',
  write: false,
  target: 'chrome110',
  define: {
    TMGMIND_LICENSE: JSON.stringify(readFileSync('LICENSE', 'utf8').trim()),
    AUTHOR_WECHAT: JSON.stringify(contactImage('author-wechat')),
    AUTHOR_ACCOUNT: JSON.stringify(contactImage('author-account')),
    'process.env.NODE_ENV': '"production"',
  },
  legalComments: 'inline',
})
const icon = readFileSync('assets/icon-32.png').toString('base64')
// Keep the embedded notice byte-identical across LF and CRLF checkouts.
const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8')
  .replace(/\r?\n/g, '\r\n')
  .replaceAll('--', '—')
const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react', 'fflate']
  .map((pkg) => pkg + '\n' + readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
  .join('\n')
  .replaceAll('--', '—')
mkdirSync('dist', { recursive: true })
writeFileSync(
  'dist/index.html',
  '<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>电商腿毛哥 · 思维导图 2.9.2</title><link rel="icon" href="data:image/png;base64,' +
    icon +
    '"><style>' +
    (
      await transform(
        [
          'style.css',
          'yz-controls.css',
          'panels.css',
          'rich.css',
          'commerce.css',
          'import28.css',
          'workspace28.css',
          'editor29.css',
          'ai29.css',
          'gesture292.css',
          'editor292.css',
        ]
          .map((name) => readFileSync(name, 'utf8'))
          .join('\n'),
        { loader: 'css', charset: 'utf8', minify: true, target: 'chrome110' },
      )
    ).code +
    '</style><div id="root"></div><script>' +
    control.code +
    '\n' +
    viz.code.replaceAll('</script', '<\\/script') +
    '\n' +
    r.outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script><!--' +
    notices +
    '\n' +
    licenses +
    '--></html>',
)
// The desktop resources expand to the same bytes as the offline page.
writeFileSync('dist/index.html.gz', gzipSync(readFileSync('dist/index.html'), { level: 9, memLevel: 7 }))
