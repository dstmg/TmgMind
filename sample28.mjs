import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {topic,seed,clean,uid} from './data.ts'
const name='通勤杯 · 14 天推广复盘（模拟）'
const dates=Array.from({length:14},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'))
const examples=[
 ['搜索推广',300,1200,[800,680,820,920,850,1120,980,1010,1140,1120,1320,1080,1260]],
 ['推荐推广',100,200,[260,320,260,190,190,240,300,280,320,310,260,220,210]],
]
const product=Object.assign(topic('通勤杯 · 500 mL'),{product:{price:79,sku:'DEMO-001',cost:40,pack:2,shipping:5,promo:9,fee:5,point:'单手开盖，适合地铁通勤'}})
const tasks=topic('下周待办',[
 {...topic('复核推荐人群'),priority:1,task:false,progress:0},
 {...topic('跟踪搜索词花费'),priority:2,task:false,progress:25},
 {...topic('确认到手价'),task:true,progress:100}
])
const ops=topic('商品测算 · 模拟',[product,tasks])
const data=examples.map(([title,spend,revenue,history],idx)=>({
 ...topic(title),ad:{spend,revenue,target:3},
 metrics:{date:dates.at(-1),clicks:idx?160:300,impressions:idx?10000:12000,label:'点击率',percent:true,formula:'点击/展现',history:history.map((revenue,i)=>({date:dates[i],spend,revenue}))},
 note:'完全模拟的数据。选中本节点后，在左侧打开「趋势对比」，查看本周与上周的投产比。'
}))
const doc=clean({...seed(-1),k:0,root:topic('通勤杯推广 · 模拟',data),index:0,sid:uid(),title:'14 天投放',pages:[{root:ops,title:'商品与任务',index:1,k:0,sid:uid(),links:[]}]})
doc.root.c[1].jump=tasks.id
const path='交付/'+name+'.tmg.json'
const encoded=JSON.stringify(doc,null,2)
if(!fs.existsSync(path)) fs.writeFileSync(path,encoded,{flag:'wx'})
const browser=await chromium.launch({channel:'chrome'})
try {
 const page=await browser.newPage({viewport:{width:1440,height:890}})
 page.setDefaultTimeout(4500)
 await page.goto(pathToFileURL('交付/电商腿毛哥-思维导图2.9.1.html').href)
 await page.locator('input[accept*="xmind"]').setInputFiles(path)
 await page.locator('[data-node]').filter({hasText:'投产比 3.50'}).first().waitFor()
 await page.getByRole('button',{name:'趋势对比',exact:true}).click()
 await page.waitForTimeout(420)
 assert.ok((await page.locator('.store25').innerText()).includes('7/7'))
 await page.screenshot({path:'verify/demo28.png'})
 console.log('PASS synthetic two-sheet sample, 14-day history, ROAS 3.50')
}finally{await browser.close()}
