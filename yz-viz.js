/* 运营之旅 · 数据可视化 1.0.0 | 无联网、存储及运行时依赖 */
(function (scope) {
'use strict'
function buildViz(css) {
  'use strict'
  const styles=new WeakMap()
  const colors = ['#415df5','#11998b','#d98327','#8353c7','#3578a6','#cd577e']
  const valid = Number.isFinite
  const fmt = (v, type='number') => {
    if (!valid(v)) return type==='text' && v != null && v!=='' ? String(v) : '—'
    if(type==='text') return String(v)
    const n = type==='rate' ? v*100 : v
    const percent = type==='rate' || type==='percent'
    const decimal = ['money','roi','percent','rate'].includes(type)
    if(n!==0 && Math.abs(n)<0.01) return (n>0?'<':'>'+'−')+(type==='money'?'¥':'')+'0.01'+(percent?'%':'')
    return (type==='money'?'¥':'')+n.toLocaleString('en-US',{minimumFractionDigits:decimal?2:0,maximumFractionDigits:2})+(percent?'%':'')
  }
  const dateNum = s => {
    if(!/^\d{4}-\d\d-\d\d$/.test(s)) return NaN
    const t=Date.parse(s+'T00:00:00Z')
    return valid(t)&&new Date(t).toISOString().slice(0,10)===s ? t/86400000 : NaN
  }
  const blank = x=>x==null || x==='' || (typeof x==='number'&&!valid(x))
  function bands(rows, edges) {
    if(!Array.isArray(edges)||edges.some((v,i)=>!valid(v)||v<=0||(i>0&&v<=edges[i-1]))) throw new RangeError('分界值须为递增正数')
    const cuts=[0,...edges], bins=cuts.map((n,i)=>({name:cuts[i+1]==null?n+' 元起':n+'–'+cuts[i+1],rows:[],value:0}))
    const other={name:'价格缺失',rows:[],value:0}
    for(const row of rows) {
      const p=row.price, target=!valid(p)||p<0 ? other : bins[edges.filter(e=>p>=e).length]
      target.rows.push(row);target.value++
    }
    if(other.value)bins.push(other)
    return bins
  }
  const provinces=[
    ['黑龙江',9,0],['吉林',9,1],['辽宁',8,2],['内蒙古',5,1],['北京',7,1],['天津',7,2],
    ['新疆',0,2],['甘肃',2,2],['宁夏',3,2],['山西',5,2],['河北',6,2],['山东',7,3],
    ['青海',1,3],['陕西',4,3],['河南',5,3],['西藏',0,4],['四川',2,4],['重庆',3,4],
    ['湖北',5,4],['安徽',6,4],['江苏',7,4],['上海',8,4],['云南',2,6],['贵州',3,5],
    ['湖南',4,5],['江西',5,5],['浙江',7,5],['广西',4,6],['广东',5,6],['福建',6,6],
    ['海南',4,8],['香港',6,7],['澳门',5,7],['台湾',7,7]
  ]
  const province = s=>String(s).trim().replace(/(壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市)$/,'')
  const types=['kpi','spark','line','rank','heat','price','region','timeline','alerts','table','report']
  function mount(host,type,options={}) {
    if(!host?.ownerDocument||!types.includes(type))throw new TypeError('检查容器和图表类型')
    const doc=host.ownerDocument, win=doc.defaultView
    const el=(tag,cls,text)=>{
      const n=doc.createElement(tag)
      if(cls)n.className=cls
      if(text!=null)n.textContent=String(text)
      return n
    }
    const btn=(label,click,cls='')=>{
      const n=el('button',cls,label);n.type='button'; n.onclick=click;return n
    }
    const svg=(tag,attrs={},label)=>{
      const n=doc.createElementNS('http://www.w3.org/2000/svg',tag)
      for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v))
      if(label!=null)n.textContent=String(label)
      return n
    }
    const accessible=(n,name,click)=>{
      n.setAttribute('aria-label',name)
      if(click){
        n.setAttribute('role','button');n.setAttribute('tabindex','0');n.onclick=click
        n.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();click()}}
      }
    }
    const root=el('div','yzv yzv-'+type), body=el('div','vz-body')
    const tree=host.getRootNode()
    const scope=tree.nodeType===9?doc.head:tree.nodeType===11&&tree.host?tree:root
    let style=styles.get(scope)
    if(!style){
      style={node:el('style','',css),count:0};scope.append(style.node);styles.set(scope,style)
    }
    style.count++
    root.append(body)
    const sub=[]
    let state={},o=options,dead=false
    const emit=(item,index)=>o.onSelect?.(item,index)
    const info=(s,cls='')=>el('div','vz-note '+cls,s)
    const empty=(message='暂无可用数据')=>body.append(info(message,'vz-empty'))
    const wrap=(child,cls='')=>{const w=el('div','vz-scroll '+cls);w.append(child);return w}
    function nested(parent,t,config){
      const box=el('div');parent.append(box)
      const child=mount(box,t,config);sub.push(child);return child
    }
    function clear(){
      sub.splice(0).forEach(x=>x.destroy());body.replaceChildren()
    }
    function spark(values,color=colors[0],format=o.format){
      const chart=svg('svg',{viewBox:'0 0 116 36',class:'vz-spark',role:'img','aria-label':values.map(x=>fmt(x,format)).join(' / ')})
      const ok=values.filter(valid)
      if(!ok.length)return info('暂无趋势')
      const min=ok.reduce((a,b)=>Math.min(a,b)), range=ok.reduce((a,b)=>Math.max(a,b))-min
      let prev
      values.forEach((v,i)=>{
        if(!valid(v)){prev=null;return}
        const x=values.length===1?58:4+i*108/(values.length-1),y=range?31-(v-min)*25/range:18
        if(prev)chart.append(svg('line',{x1:prev.x,y1:prev.y,x2:x,y2:y,stroke:color,'stroke-width':1.8,'stroke-linecap':'round'}))
        const dot=svg('circle',{cx:x,cy:y,r:i===values.length-1?2.9:1.1,fill:color})
        dot.append(svg('title',{},fmt(v,format)));chart.append(dot);prev={x,y}
      })
      return chart
    }
    function kpi(){
      if(!o.items?.length)return empty()
      const group=el('div','vz-metrics')
      const sync=()=>Array.from(group.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===state.selected)))
      state.selected=o.selected??0
      o.items.forEach((m,i)=>{
        const b=o.onSelect?btn('',()=>{state.selected=i;sync();emit(m,i)},'vz-k'):el('div','vz-k')
        const title=el('span','vz-kname',m.name)
        b.append(title,el('strong','',fmt(m.value,m.format)))
        const bottom=el('div','vz-kbottom')
        const baseline=m.baseline||'上期'
        let comparison=baseline+' '+fmt(m.previous,m.format),tone=''
        if(valid(m.value)&&valid(m.previous)&&m.previous>0&&m.comparable!==false&&(!m.minBase||m.previous>=m.minBase)){
          const d=(m.value-m.previous)/m.previous
          comparison=baseline+' '+(d>0?'↑ ':d<0?'↓ ':'')+fmt(Math.abs(d),'rate')
          if(d&&['up','down'].includes(m.better))tone=(d>0)===(m.better==='up')?'vz-good':'vz-warn'
        }
        bottom.append(el('span',tone,m.note??comparison))
        if(m.values?.length)bottom.append(spark(m.values,colors[0],m.format))
        b.title=m.name+' · '+fmt(m.value,m.format)+' / '+baseline+' '+fmt(m.previous,m.format)
        b.append(bottom);group.append(b)
      })
      if(o.onSelect)sync()
      body.append(group)
    }
    function line(){
      const labels=o.labels||[],series=o.series||[], n=labels.length
      if(!n||!series.length)return empty()
      if(series.some(s=>s.values?.length!==n)) throw new RangeError('序列长度与横轴不一致')
      const times=labels.map(dateNum),dated=times.every(valid)
      if(o.daily&&!dated)throw new RangeError('逐日图需提供有效日期')
      if(dated&&times.some((t,i)=>i&&t<=times[i-1]))throw new RangeError('日期必须递增且唯一')
      const hidden=new Set(), keys=el('div','vz-keys'), plot=el('div','vz-plot'),tip=el('div','vz-read')
      tip.setAttribute('aria-live','polite')
      series.forEach((s,i)=>{
        const b=btn(s.name,()=>{
          if(hidden.has(i))hidden.delete(i)
          else if(hidden.size<series.length-1)hidden.add(i)
          b.setAttribute('aria-pressed',String(!hidden.has(i)));draw()
        },'vz-key')
        b.style.setProperty('--tone',s.dashed?'#8999b1':colors[i%colors.length]);b.setAttribute('aria-pressed','true');keys.append(b)
      })
      body.append(keys,plot,tip)
      let cursor=n-1
      function draw(){
        plot.replaceChildren();tip.replaceChildren()
        const active=series.map((s,i)=>({...s,i})).filter(s=>!hidden.has(s.i))
        const vs=active.flatMap(s=>s.values.filter(valid))
        if(!vs.length){plot.append(info('当前序列无有效读数','vz-empty'));return}
        const lo=vs.reduce((a,v)=>Math.min(a,v),0),high=vs.reduce((a,v)=>Math.max(a,v),0),span=high-lo||1
        const step=10**Math.floor(Math.log10(span/4))
        const tick=Math.ceil(span/4/step)*step
        const min=Math.floor(lo/tick)*tick, max=Math.ceil(high/tick)*tick||(!lo?tick:0)
        const w=Math.max(252,Math.floor(plot.clientWidth)),h=w<560?212:238
        const left=Math.min(w*0.5,Math.max(fmt(max,o.format).length,fmt(min,o.format).length)*7+15), right=w-16,base=h-32
        const x=i=>n===1?(left+right)/2:left+(right-left)*(dated?(times[i]-times[0])/(times[n-1]-times[0]):i/(n-1))
        const y=v=>base-(v-min)/(max-min)*(base-14)
        const g=svg('svg',{width:w,height:h,viewBox:'0 0 '+w+' '+h,role:'group','aria-label':o.title||'趋势'})
        plot.append(g)
        for(let i=0;i<=Math.round((max-min)/tick);i++){
          const v=Number((min+i*tick).toPrecision(12)),p=y(v)
          g.append(svg('line',{x1:left,y1:p,x2:right,y2:p,class:'vz-grid'}),svg('text',{x:left-10,y:p+4,'text-anchor':'end'},fmt(v,o.format)))
        }
        let last=-Infinity
        labels.forEach((l,i)=>{
          if(i<n-1&&(x(i)-last<64||right-x(i)<59))return
          last=x(i)
          g.append(svg('text',{x:x(i),y:h-7,'text-anchor':i===n-1?'end':i?'middle':'start'},dated?l.slice(5):l))
        })
        const rule=svg('line',{y1:10,y2:base,class:'vz-guide'});g.append(rule)
        const dots=[]
        for(const s of active){
          const c=s.dashed?'#8999b1':colors[s.i%colors.length]
          let d='',connect=false
          s.values.forEach((v,i)=>{
            if(!valid(v)){connect=false;return}
            const link=connect&&(!dated||!o.daily||times[i]===times[i-1]+1)
            d+=(link?'L':'M')+x(i)+' '+y(v);connect=true
          })
          const path=svg('path',{d,fill:'none',stroke:c,'stroke-width':2.5,'stroke-linejoin':'round','stroke-linecap':'round'})
          if(s.dashed)path.setAttribute('stroke-dasharray','6 5')
          g.append(path)
          s.values.forEach((v,i)=>{
            if(!valid(v))return
            const dot=svg('circle',{cx:x(i),cy:y(v),fill:c,stroke:'white','stroke-width':1.5,r:3.5})
            dots.push([dot,i]);g.append(dot)
          })
        }
        function show(i){
          cursor=i;rule.setAttribute('x1',x(i));rule.setAttribute('x2',x(i))
          dots.forEach(([dot,j])=>dot.setAttribute('r',j===i?5:n>60?1.2:3.4))
          tip.replaceChildren(el('b','',labels[i]))
          for(const s of active){
            const val=el('span','vz-key',s.name+'  '+fmt(s.values[i],o.format))
            val.style.setProperty('--tone',s.dashed?'#8999b1':colors[s.i%colors.length]);tip.append(val)
          }
        }
        labels.forEach((l,i)=>{
          const a=i?(x(i-1)+x(i))/2:left-5, b=i===n-1?right+5:(x(i+1)+x(i))/2
          const hit=svg('rect',{x:a,y:3,width:b-a,height:base,fill:'transparent',tabindex:0,class:'vz-hit'})
          const title=l+' '+active.map(s=>s.name+' '+fmt(s.values[i],o.format)).join('，')
          accessible(hit,title,o.onSelect?()=>{show(i);emit({label:l,values:active.map(s=>s.values[i])},i)}:null)
          hit.onpointerenter=hit.onfocus=()=>show(i);g.append(hit)
        })
        show(cursor)
      }
      let width=plot.clientWidth
      draw()
      if(win.ResizeObserver){
        const ro=new win.ResizeObserver(()=>{if(plot.clientWidth!==width){width=plot.clientWidth;draw()}})
        ro.observe(plot);sub.push({destroy:()=>ro.disconnect()})
      }
    }
    function bars(){
      const price=type==='price'
      let items=price?bands(o.rows||[],o.edges||[]):[...(o.items||[])]
      if(price&&!o.rows?.length||!items.length)return empty()
      if(items.some(r=>valid(r.value)&&r.value<0))throw new RangeError('占比条仅支持非负值')
      if(!price)items.sort((a,b)=>(valid(b.value)?b.value:-Infinity)-(valid(a.value)?a.value:-Infinity))
      const peak=items.reduce((a,r)=>valid(r.value)?Math.max(a,r.value):a,0)
      const box=el('div','vz-bars')
      items.slice(0,o.limit??items.length).forEach((r,i)=>{
        const b=o.onSelect?btn('',()=>emit(r,i),'vz-row'):el('div','vz-row')
        const label=el('span','vz-label',r.name)
        if(!price)label.prepend(el('b','vz-idx',String(i+1).padStart(2,'0')))
        const track=el('span','vz-track'),fill=el('span')
        fill.style.width=(peak&&valid(r.value)?100*r.value/peak:0)+'%'
        track.append(fill)
        b.append(label,track,el('b','',fmt(r.value,price?'number':o.format)))
        if(price)b.append(el('span','vz-muted',fmt(r.value/o.rows.length,'rate')))
        box.append(b)
      })
      body.append(box)
      if(price)body.append(info('单价（元） · 左含右不含 · 共 '+o.rows.length+' 条'+(items.at(-1).name==='价格缺失'?'，含价格缺失项':'')))
    }
    function shade(n,v,max){
      n.classList.add(!valid(v)?'vz-na':'vz-s'+(v===0?0:Math.min(5,Math.ceil(v/max*5))))
    }
    function scale(max){
      const key=el('div','vz-scale','0')
      for(let i=0;i<=5;i++)key.append(el('i','vz-s'+i))
      key.append(el('span','',fmt(max,o.format)),el('i','vz-na'),'缺失');body.append(key)
    }
    function heat(){
      if(!o.rows?.length||!o.labels?.length)return empty()
      const vs=o.rows.flatMap(r=>r.values.filter(valid))
      if(vs.some(v=>v<0)||o.rows.some(r=>r.values.length!==o.labels.length))throw new RangeError('请提供非负、对齐的数值')
      const max=vs.length?vs.reduce((a,v)=>Math.max(a,v),0):null
      const t=el('table','vz-matrix'),tr=t.createTHead().insertRow()
      for(const s of [o.corner||'',...o.labels])tr.append(el('th','',s))
      const tb=t.createTBody()
      o.rows.forEach((r,i)=>{
        const row=tb.insertRow();row.append(el('th','',r.name))
        r.values.forEach((v,j)=>{
          const p={row:i,col:j,name:r.name,label:o.labels[j],value:v}
          const b=o.onSelect?btn('',()=>emit(p,j)):el('span')
          b.textContent=fmt(v,o.format);b.title=[p.name,p.label,b.textContent].join(' · ')
          b.setAttribute('aria-label',b.title);shade(b,v,max);row.insertCell().append(b)
        })
      })
      body.append(wrap(t));if(valid(max))scale(max);else empty()
    }
    function region(){
      const data=new Map()
      for(const r of o.items||[]){
        const name=province(r.name)
        if(data.has(name)||valid(r.value)&&r.value<0) throw new RangeError('请按省份去重并提供非负数值')
        data.set(name,r)
      }
      if(!data.size)return empty()
      const mapped=o.shapes?o.shapes.map(([s])=>province(s)):provinces.map(p=>p[0])
      const vals=mapped.map(name=>data.get(name)?.value).filter(valid)
      const max=vals.length?Math.max(...vals):0
      const area=el('div','vz-map'),read=info('','vz-loc')
      const title=(name,r)=>name+' · '+fmt(r?.value,o.format)
      const bind=(node,name)=>{
        const r=data.get(name)
        const text=title(name,r)
        shade(node,r?.value,max)
        node.onpointerenter=node.onfocus=()=>{read.textContent=text}
        const action=()=>{read.textContent=text;if(r)emit(r,mapped.indexOf(name))}
        if(node.tagName==='BUTTON'){node.title=text;node.setAttribute('aria-label',text);node.onclick=action}
        else {accessible(node,text,action);node.append(svg('title',{},text))}
      }
      if(o.shapes){
        const map=svg('svg',{viewBox:o.viewBox||'0 0 500 400',role:'group','aria-label':'省级分布'})
        for(const [name,d] of o.shapes){
          const p=svg('path',{d}); bind(p,province(name));map.append(p)
        }
        area.append(map)
      }else{
        const grid=el('div','vz-tiles')
        for(const [name,x,y] of provinces){
          const b=btn(name,null);b.style.gridArea=(y+1)+' / '+(x+1);bind(b,name);grid.append(b)
        }
        area.append(grid)
      }
      const ordered=[...data.values()].sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity))
      read.textContent=title(ordered[0].name,ordered[0])
      const ranks=el('div','vz-locations')
      ordered.forEach((r,i)=>{
        const b=btn('',()=>{read.textContent=title(r.name,r);emit(r,i)})
        b.append(el('span','',r.name),el('b','',fmt(r.value,o.format)));ranks.append(b)
      })
      area.append(ranks);body.append(area,read)
      if(vals.length)scale(max)
      if(!o.shapes)body.append(info('省级方格示意 · 位置及面积不代表行政边界'))
    }
    function timeline(){
      if(!o.items?.length)return empty()
      const items=o.items.map(r=>({...r,a:dateNum(r.start),b:dateNum(r.end)})).sort((a,b)=>a.a-b.a)
      if(items.some((r,i)=>!valid(r.a)||!valid(r.b)||r.b<r.a||i&&r.a<=items[i-1].b))throw new RangeError('请提供有效且互不重叠的起止日期')
      const line=el('div','vz-periods')
      let next=items[0].a
      items.forEach((r,i)=>{
        if(r.a>next){const gap=el('span','vz-gap','缺 '+(r.a-next)+' 天');gap.style.flexGrow=r.a-next;line.append(gap)}
        const cell=o.onSelect?btn('',()=>emit(r,i)):el('div')
        cell.style.flexGrow=r.b-r.a+1;cell.style.setProperty('--tone',colors[i%colors.length])
        cell.append(el('b','',r.name),el('small','',r.start+' 至 '+r.end),el('span','',r.b-r.a+1+' 天'+(r.detail?' · '+r.detail:'')))
        line.append(cell);next=r.b+1
      })
      body.append(wrap(line))
    }
    function alerts(){
      if(!o.items?.length&&o.rules){
        const matched=o.rules.flatMap(rule=>{
          if(!valid(rule.limit)||!['gt','lt','gte','lte'].includes(rule.op))throw new TypeError('核对提醒阈值和比较方式')
          const v=rule.value,t=rule.limit
          if(!valid(v)||!({gt:v>t,lt:v<t,gte:v>=t,lte:v<=t})[rule.op])return []
          return [{...rule,level:rule.level||'warning',detail:rule.detail||fmt(v,rule.format)+' '+({gt:'>',lt:'<',gte:'≥',lte:'≤'})[rule.op]+' '+fmt(t,rule.format)}]
        })
        o={...o,items:matched,empty:o.empty||(o.rules.some(r=>!valid(r.value))?'有指标缺失，暂无可确认提醒':'暂无触发项')}
      }
      if(!o.items?.length)return empty(o.empty||'暂无提醒')
      o.items.forEach((r,i)=>{
        const row=el('div','vz-alert')
        row.append(el('span',r.level==='warning'?'vz-warn':'vz-muted',r.level==='warning'?'待核对':'提示'),el('b','',r.name),el('span','',r.detail))
        if(o.onSelect)row.append(btn(r.action||'查看明细',()=>emit(r,i),'vz-action'))
        body.append(row)
      })
    }
    function table(){
      const cols=o.columns||[], data=o.rows||[]
      if(!cols.length||!data.length)return empty()
      const size=Number.isInteger(o.pageSize)&&o.pageSize>0?o.pageSize:10
      let q='',sort=null,dir=1,page=0
      const filter=el('input','vz-filter')
      filter.type='search';filter.placeholder=o.placeholder||'搜索明细';filter.setAttribute('aria-label',filter.placeholder)
      const tools=el('div','vz-tools'),count=info(''),t=el('table','vz-table')
      const head=t.createTHead().insertRow(),tb=t.createTBody(),pageText=el('span')
      const prev=btn('上一页',()=>{page--;draw()},'vz-action'),next=btn('下一页',()=>{page++;draw()},'vz-action')
      const pager=el('div','vz-pager');pager.append(prev,pageText,next)
      tools.append(filter,count);body.append(tools,wrap(t),pager)
      const num=c=>c.format&&c.format!=='text'
      const cell=(r,c)=>fmt(r[c.key],c.format||'text')
      cols.forEach(c=>{
        const h=el('th',num(c)?'vz-num':'')
        const b=btn(c.name,()=>{dir=sort===c?-dir:num(c)?-1:1;sort=c;page=0;draw()})
        h.append(b);head.append(h)
      })
      if(o.onSelect)head.append(el('th','','操作'))
      filter.oninput=()=>{q=filter.value.trim().toLowerCase();page=0;draw()}
      function draw(){
        const rows=data.filter(r=>cols.some(c=>[cell(r,c),r[c.key]??''].join(' ').toLowerCase().includes(q)))
        if(sort)rows.sort((a,b)=>{
          const x=a[sort.key],y=b[sort.key],numeric=num(sort)
          const na=numeric?!valid(x):blank(x),nb=numeric?!valid(y):blank(y)
          if(na||nb)return Number(na)-Number(nb)
          return dir*(numeric?x-y:String(x).localeCompare(String(y),'zh-CN'))
        })
        cols.forEach((c,i)=>{
          const h=head.cells[i];h.setAttribute('aria-sort',c===sort?(dir===1?'ascending':'descending'):'none')
          h.firstChild.textContent=c.name+(sort===c?dir===1?' ↑':' ↓':' ↕')
        })
        tb.replaceChildren()
        rows.slice(page*size,page*size+size).forEach((r,i)=>{
          const tr=tb.insertRow()
          for(const c of cols)tr.append(el('td',num(c)?'vz-num':'',cell(r,c)))
          if(o.onSelect)tr.insertCell().append(btn('查看',()=>emit(r,page*size+i),'vz-action'))
        })
        const pages=Math.ceil(rows.length/size)
        count.textContent=rows.length?'共 '+rows.length+' 条':'无匹配记录'
        pageText.textContent=(pages?page+1:0)+' / '+pages;prev.disabled=!page;next.disabled=page+1>=pages;pager.hidden=pages<2
      }
      draw()
    }
    function report(){
      const top=el('header','vz-heading')
      top.append(el('h1','',o.title||'经营报告'),info(o.subtitle||''));body.append(top)
      for(const s of o.sections||[]){
        if(s.type==='report')throw new TypeError('请勿嵌套报告')
        const part=el('section','vz-section');body.append(part)
        nested(part,s.type,s)
      }
      if(o.footer)body.append(info(o.footer))
    }
    function render(){
      clear()
      if(type!=='report'&&o.title)body.append(el('h3','vz-title',o.title))
      if(o.state&&['loading','empty','error'].includes(o.state))return empty(o.message||({loading:'正在加载…',empty:'暂无数据',error:'读取失败'})[o.state])
      if(o.state==='stale')body.append(info(o.message||'上次保存的数据 · 等待更新','vz-warn'))
      const renderers={kpi,spark:()=>body.append(spark(o.values||[])),line,rank:bars,heat,price:bars,region,timeline,alerts,table,report}
      renderers[type]()
      if(o.caption)body.append(info(o.caption))
    }
    host.append(root)
    function destroy(){
      if(dead)return
      dead=true;clear();root.remove()
      if(!--style.count){style.node.remove();styles.delete(scope)}
    }
    try{render()}catch(e){destroy();throw e}
    return {root,update(next){if(dead)throw new Error('实例已销毁');o=next;render()},destroy}
  }
  function html(config){
    const json=JSON.stringify(JSON.stringify(config)).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')
    return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>经营报告</title><style>main{max-width:1180px;margin:auto;padding:2vw}</style><main></main><script>const config=JSON.parse('+json+');document.title=config.title||"经营报告";('+buildViz.toString()+')('+JSON.stringify(css)+').report(document.querySelector("main"),config)</'+'script></html>'
  }
  const api={version:'1.0.0',mount,fmt,bands,html}
  for(const type of types)api[type]=(host,options)=>mount(host,type,options)
  return Object.freeze(api)
}
scope.YzViz=buildViz(`.yzv{--v-ink:#172238;--v-dim:#596988;--v-blue:var(--yz-main,#455df4);--v-line:#e6ebf5;--v-hint:#f3f6fc;min-width:0;color:var(--v-ink);font:13px/1.55 Arial,"Microsoft YaHei UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;container-type:inline-size;overflow-wrap:anywhere}
.yzv *{box-sizing:border-box}
.yzv :is(button,input){font:inherit;color:inherit}
.yzv button{border:0;background:none;padding:0;cursor:pointer;text-align:inherit}
.yzv button:disabled{cursor:default;opacity:.48}
.yzv :focus-visible{outline:2px solid var(--v-blue);outline-offset:-2px}
.yzv .vz-title{font-size:16px;margin:0 0 14px}
.yzv .vz-note,.yzv .vz-muted{font-size:12px;color:var(--v-dim)}
.yzv .vz-body>.vz-note{margin-top:10px}
.yzv .vz-empty{text-align:center;padding:28px 8px;background:var(--v-hint);border-radius:8px}
.yzv .vz-good{color:#00836a}.yzv .vz-warn{color:#b64d0a}
.yzv .vz-scroll{overflow:auto;max-width:100%}
.yzv .vz-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:16px}
.yzv .vz-k{display:flex;flex-direction:column;text-align:left;min-width:0;gap:5px;padding:8px 6px 12px;border-bottom:2px solid transparent}
.yzv .vz-k[aria-pressed=true]{border-color:var(--v-blue)}
.yzv .vz-kname{color:var(--v-dim)}
.yzv .vz-k[aria-pressed=true] .vz-kname{color:var(--v-blue);font-weight:bold}
.yzv .vz-k strong{font-size:clamp(21px,3.1cqw,30px);line-height:1.25;letter-spacing:-.35px}
.yzv .vz-kbottom{display:flex;align-items:center;justify-content:space-between;gap:3px;color:var(--v-dim);font-size:12px;flex-wrap:wrap;width:100%}
.yzv .vz-spark{width:100%;height:44px;display:block}
.yzv .vz-kbottom .vz-spark{width:38%;height:30px}
.yzv .vz-keys,.yzv .vz-read,.yzv .vz-tools,.yzv .vz-pager{display:flex;gap:10px 20px;flex-wrap:wrap;align-items:center}
.yzv .vz-key{display:inline-flex;align-items:center;gap:7px;font-size:12px;min-height:26px}
.yzv .vz-key:before{content:"";width:10px;height:10px;border-radius:3px;background:var(--tone)}
.yzv .vz-key[aria-pressed=false]{opacity:.56;text-decoration:line-through}
.yzv .vz-plot{margin:10px 0;line-height:0;overflow:hidden}
.yzv .vz-plot svg{max-width:100%;height:auto}
.yzv .vz-grid{stroke:#dfe5f3;stroke-dasharray:4 4}
.yzv .vz-guide{stroke:#a7b5cf;stroke-dasharray:3 4}
.yzv .vz-plot text{font-size:11px;fill:var(--v-dim)}
.yzv .vz-hit[role=button],.yzv .vz-map path{cursor:pointer}
.yzv .vz-read{background:#f6f8fd;border-radius:6px;padding:5px 12px;gap:3px 18px;min-height:36px}
.yzv .vz-bars{display:grid;gap:5px}
.yzv .vz-row{display:flex;align-items:center;gap:14px;padding:9px 2px;font-size:13px}
.yzv .vz-label{flex:0 0 33%;display:flex;gap:10px;align-items:center}
.yzv .vz-idx{white-space:nowrap;flex:none;font-size:12px;color:var(--v-dim);font-weight:normal}
.yzv .vz-track{flex:1;background:#eef2fc;border-radius:3px;overflow:hidden;height:9px}
.yzv .vz-track span{display:block;background:#8ea2ff;height:100%}
.yzv .vz-row:first-child .vz-track span,.yzv-price .vz-row .vz-track span{background:linear-gradient(90deg,#7c9afa,#425ff1)}
.yzv .vz-row>b{min-width:72px;text-align:right}
.yzv-price .vz-row>b{min-width:32px}
.yzv-price .vz-row .vz-muted{width:48px;text-align:right}
.yzv .vz-matrix,.yzv .vz-table{width:100%;font:inherit;text-align:left}
.yzv .vz-matrix{border-spacing:4px}
.yzv .vz-matrix th{color:var(--v-dim);font-size:12px;text-align:center;font-weight:normal;white-space:nowrap;padding:5px}
.yzv .vz-matrix th:first-child{text-align:left}
.yzv .vz-matrix td{padding:0}
.yzv .vz-matrix td>*{display:block;width:100%;text-align:center;white-space:nowrap;padding:12px 7px;border-radius:5px}
.yzv :is(.vz-na,.vz-s0,.vz-s1,.vz-s2,.vz-s3,.vz-s4,.vz-s5){background-color:var(--paint);fill:var(--paint);color:var(--fg,#1b3158)}
.yzv .vz-na{--paint:#f0f2f6;--fg:#68738a}
.yzv .vz-s0{--paint:#fff;box-shadow:inset 0 0 0 1px #d7e2fb}
.yzv .vz-s1{--paint:#e6edff}.yzv .vz-s2{--paint:#c9d9ff}.yzv .vz-s3{--paint:#9bb9ff}
.yzv .vz-s4{--paint:#506de0;--fg:#fff}.yzv .vz-s5{--paint:#2c45bd;--fg:#fff}
.yzv .vz-scale{display:flex;gap:4px;align-items:center;color:var(--v-dim);font-size:12px;margin-top:12px}
.yzv .vz-scale i{width:17px;height:10px;border-radius:2px}
.yzv .vz-scale .vz-na{margin-left:14px}
.yzv .vz-map{display:grid;grid-template-columns:minmax(0,1fr) 28%;gap:18px;align-items:center}
.yzv .vz-map svg{width:100%;max-height:340px}
.yzv .vz-map path{stroke:white;stroke-width:.8}
.yzv .vz-map path:hover,.yzv .vz-map path:focus{stroke:#142554;stroke-width:1.6}
.yzv .vz-tiles{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));grid-template-rows:repeat(9,28px);gap:3px}
.yzv .vz-tiles button{border-radius:4px;text-align:center;font-size:11px;line-height:1.15}
.yzv .vz-tiles button:hover,.yzv .vz-matrix button:hover{outline:2px solid #5262bc;outline-offset:-2px}
.yzv .vz-locations{max-height:250px;overflow:auto}
.yzv .vz-locations button{width:100%;display:flex;justify-content:space-between;gap:8px;padding:6px;align-items:center}
.yzv .vz-loc{font-weight:bold}
.yzv .vz-periods{display:flex;gap:6px;align-items:stretch}
.yzv .vz-periods>*{display:grid;min-width:174px;flex-basis:0;border-top:3px solid var(--tone,#bbc6dc);padding:13px 14px;background:#f5f8ff;gap:6px;text-align:left}
.yzv .vz-periods small{font-size:12px;color:var(--v-dim)}
.yzv .vz-periods .vz-gap{min-width:80px;align-content:center;background:#f8f9fb}
.yzv .vz-alert{display:flex;align-items:center;gap:8px 15px;flex-wrap:wrap;padding:11px 0;border-bottom:1px solid var(--v-line)}
.yzv .vz-alert:last-child{border-bottom:0}
.yzv .vz-alert span:nth-child(3){flex:1 1 180px;color:var(--v-dim)}
.yzv .vz-action{color:var(--v-blue);padding:5px 8px;border-radius:6px;white-space:nowrap}
.yzv .vz-table{border-collapse:collapse;font-size:14px}
.yzv .vz-table th,.yzv .vz-table td{padding:11px 12px;white-space:nowrap;border-bottom:1px solid var(--v-line)}
.yzv .vz-table th{background:#f4f7fc;color:var(--v-dim);font-size:13px;font-weight:normal}
.yzv .vz-table th[aria-sort=ascending],.yzv .vz-table th[aria-sort=descending]{color:var(--v-blue)}
.yzv .vz-table .vz-num{text-align:right}
.yzv .vz-tools{margin:0 0 14px}
.yzv .vz-filter{background:var(--v-hint);border:1px solid var(--v-line);border-radius:10px;padding:0 12px;height:35px;width:min(100%,250px)}
.yzv .vz-pager{justify-content:flex-end;margin-top:14px;gap:12px}
.yzv [hidden]{display:none}
.yzv button:is(.vz-action,.vz-k,.vz-row):hover,.yzv .vz-table tbody tr:hover,.yzv .vz-locations button:hover,.yzv .vz-periods button:hover{background-color:#eff4ff}
.yzv .vz-heading h1{font-size:23px;margin:6px 0}
.yzv .vz-section{margin:22px 0;border-top:1px solid var(--v-line);padding-top:22px}
@container(max-width:635px){
.yzv .vz-map{grid-template-columns:1fr;gap:10px}
.yzv .vz-locations{display:grid;grid-template-columns:1fr 1fr;gap:0 10px;max-height:120px}
.yzv .vz-metrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.yzv .vz-kbottom .vz-spark{width:100%;max-width:90px}
.yzv .vz-row{gap:7px;font-size:12px}
.yzv .vz-tiles{gap:2px}
}
@container(max-width:480px){
.yzv .vz-alert{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px}
.yzv .vz-alert span:nth-child(3){grid-row:2;grid-column:1/-1}
.yzv .vz-alert button{grid-column:3;grid-row:1}
.yzv .vz-label{flex-basis:41%;gap:6px}
.yzv .vz-kbottom{flex-direction:column;align-items:flex-start}
}
@media print{.yzv .vz-section{break-inside:avoid}.yzv{print-color-adjust:exact}}`)
})(globalThis)
