import { chromium } from 'playwright-core'
import fs from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1530, height: 2028 } })
await p.setContent(
  '<style>body{margin:0;display:grid;grid-template-columns:repeat(5,306px)}div{height:253px;position:relative;border:1px solid #ddd}b{position:absolute;bottom:2px;left:5px;font:12px sans-serif}img{width:100%;height:230px}</style>' +
    JSON.parse(fs.readFileSync('verify/layouts.json'))
      .map(
        ({ name }, i) =>
          '<div><img src="data:image/png;base64,' +
          fs.readFileSync('verify/' + i + '.png').toString('base64') +
          '"><b>' +
          i +
          ' ' +
          name +
          '</b></div>',
      )
      .join(''),
)
await p.screenshot({ path: 'verify/sheet.png', fullPage: true })
await b.close()
