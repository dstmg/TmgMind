// Open the actual packaged HTML in WebKit. Only native dialogs/transport are mocked.
import { webkit } from 'playwright-core'
import { unzipSync } from 'fflate'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const version = JSON.parse(readFileSync('package.json')).version
const folder = '交付/Mac-' + version + '-预览版/'
const archive = unzipSync(readFileSync(folder + 'TmgMind-' + version + '-macOS-universal-preview.zip'))
const tmp = 'verify/macos'
mkdirSync(tmp, {recursive:true})
const path = tmp + '/preview.html'
writeFileSync(path, archive['TmgMind.app/Contents/Resources/editor.html'])
const browser = await webkit.launch()
const page = await browser.newPage({viewport:{width:1440,height:850},offline:true})
const errors=[]
page.setDefaultTimeout(5500)
page.on('pageerror', e=>errors.push(e.message))
page.on('console', e=>{ if(e.type()==='error') errors.push(e.text().slice(0,120)) })
page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push('external network')})
const byName=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).first()
let save
const results=[]
let cancelNext=false
await page.exposeFunction('saveFixture',msg=>{
  if(msg.op==='begin'){
    if(cancelNext){cancelNext=false;return 'cancel'}
    assert(!save)
    save={name:msg.name, size:msg.size, chunks:[]}
  } else if(msg.op==='chunk'){
    assert(msg.data.length<=512*1024)
    save.chunks.push(Buffer.from(msg.data,'base64'))
  } else if(msg.op==='finish'){
    const bytes=Buffer.concat(save.chunks)
    assert.equal(bytes.length,save.size)
    results.push({name:save.name,bytes})
    save=null
  } else if(msg.op==='cancel') save=null
  else throw Error('unknown operation')
  return 'ok'
})
await page.addInitScript(()=>{
  window.webkit={messageHandlers:{
    tmgSave:{postMessage:(msg)=>window.saveFixture(msg)},
    tmgChat:{postMessage:async msg=>{
      window.modelCalled=JSON.parse(msg.envelope).url
      return {status:200,content:'核对商品库存'}
    }}
  }}
})
const nodes=()=>page.locator('[data-node]').count()
async function exported(label) {
  const before=results.length
  await byName('导出').click()
  await byName(label,page.locator('.exports')).click()
  for(let i=0;results.length===before && i<100;i++) await page.waitForTimeout(70)
  assert.equal(results.length,before+1,label+' failed: '+errors.join(','))
  return results.at(-1)
}
try{
  await page.goto(pathToFileURL(path).href)
  await page.waitForFunction(()=>document.querySelectorAll('[data-node]').length===17)
  assert(await page.evaluate(()=>window.__TMG_MAC__))
  await page.waitForTimeout(350)
  await page.screenshot({path:tmp+'/editor.png'})
  cancelNext=true
  await page.keyboard.press('Meta+s')
  await page.waitForTimeout(250)
  assert.equal(results.length,0)
  const doc=await exported('可编辑导图')
  assert(doc.name.endsWith('.tmg.json'))
  assert.equal(JSON.parse(doc.bytes).root.t,'新品上市计划')
  const modern=await exported('XMind 导图')
  assert(unzipSync(modern.bytes)['content.json'])
  assert(unzipSync((await exported('XMind 8 兼容版')).bytes)['content.xml'])
  assert(unzipSync((await exported('Excel 表格')).bytes)['xl/workbook.xml'])
  for(const [label,prefix] of [['PNG 图片','89504e47'],['透明底 PNG','89504e47'],['JPG 图片','ffd8ff'],['WebP 图片','52494646']]){
    const file=await exported(label)
    const magic=label==='WebP 图片' && file.name.endsWith('.png')?'89504e47':prefix
    assert(file.bytes.toString('hex',0,4).startsWith(magic),label)
  }
  for(const label of ['SVG 矢量图','纯文本大纲','Markdown 大纲']) assert((await exported(label)).bytes.toString().includes('新品上市计划'))
  console.log('11 export formats and cancel passed')
  const input=page.locator('input[accept*=xmind]')
  const map=JSON.parse(doc.bytes)
  map.root.t='Mac 复盘测试'
  map.root.note='测'.repeat(9500)
  for(const child of map.root.c) child.note='多字节保存测试'.repeat(1000)
  const load=async (name,buffer)=>input.setInputFiles({name,buffer,mimeType:'application/octet-stream'})
  await load('模拟.tmg.json',Buffer.from(JSON.stringify(map)))
  await page.locator('[data-node]').getByText('Mac 复盘测试',{exact:true}).first().waitFor()
  await page.waitForTimeout(950)
  await page.reload()
  await page.locator('[data-node]').getByText('Mac 复盘测试',{exact:true}).first().waitFor()
  const copy=JSON.parse((await exported('可编辑导图')).bytes)
  assert.equal(copy.root.note,map.root.note)
  await load('演示.xmind',modern.bytes)
  await page.locator('[data-node]').getByText('新品上市计划',{exact:true}).first().waitFor()
  assert.equal(await nodes(),17)
  console.log('Local save, reload and XMind round trip passed')
  await page.locator('nav').getByText('AI 对话',{exact:true}).click()
  const box=page.locator('.ai-side29')
  await byName('模型设置',box).click()
  await box.locator('[aria-label="API Key"]').fill('non-live-fixture')
  await byName('完成设置',box).click()
  await byName('仅提问',box).click()
  await box.locator('[aria-label="输入问题"]').fill('新品上市前要做什么？')
  await byName('发送',box).click()
  await box.getByText('核对商品库存',{exact:true}).first().waitFor()
  assert.equal(await page.evaluate(()=>window.modelCalled),'https://api.deepseek.com/chat/completions')
  console.log('AI UI and mock native bridge passed')
  await page.locator('nav').getByText('电商工具',{exact:true}).click()
  await byName('Excel 表格',page.locator('.store25')).click()
  await page.locator('.imp textarea').fill('计划名称\t总花费(元)\t交易额(元)\t支付金额\n搜索\t100\t500\t1200\n推荐\t200\t700\t1000')
  await byName('预览内容',page.locator('.imp')).click()
  await page.locator('.imp-summary').waitFor()
  assert.match(await page.locator('.imp-totals').textContent(),/300\.00.*1,200\.00.*4\.00/)
  assert.deepEqual(errors,[])
  console.log('Offline table preview and totals passed, no network or script errors')
} catch(e) {
  console.log(errors.slice(0,5))
  await page.screenshot({path:tmp+'/test-error.png'}).catch(()=>{})
  throw e
} finally{await browser.close()}
