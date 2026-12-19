/* 运营之旅公共控件 v1.0.0. No network, framework or storage dependencies. */
function YzControls(root, options = {}) {
  if (!root || root.nodeType !== 1) throw new TypeError('请传入控件容器元素')
  if (root.__yzControls) return root.__yzControls
  const doc = root.ownerDocument, win = doc.defaultView
  const controller = new AbortController()
  const listen = (el, name, cb, capture=false) => el.addEventListener(name, cb, {capture, signal:controller.signal})
  const uid = 'yz-' + Math.random().toString(36).slice(2)
  const targetOf=e=>e.composedPath?.()[0]||e.target
  const field = 'select:not([multiple]):not([size]),input[type=date]'
  const node = (tag, cls, label) => {
    const e = doc.createElement(tag)
    e.className = cls
    if (label != null) e.textContent = label
    if (tag==='button') e.type='button'
    return e
  }
  const iso = date => [String(date.getFullYear()).padStart(4,'0'),date.getMonth()+1,date.getDate()].map(v=>String(v).padStart(2,'0')).join('-')
  const parse = s => new Date(s+'T12:00:00')
  root.classList.add('yz-ui')
  let state
  function close(restore=true) {
    if (!state) return
    const {source,box,prior,observer} = state
    state = null
    observer.disconnect()
    box.remove()
    for (const [name, value] of prior) {
      if (value===null) source.removeAttribute(name)
      else source.setAttribute(name,value)
    }
    if (restore && source.isConnected) source.focus({preventScroll:true})
  }
  function position() {
    if (!state) return
    const {box,source} = state
    if (!source.isConnected || !source.getClientRects().length || source.disabled) return close(false)
    const r=source.getBoundingClientRect(), w=win.innerWidth, h=win.innerHeight
    const below=h-r.bottom-16, above=r.top-16
    const top=below<Math.min(330,box.scrollHeight) && above>below
    const room=Math.max(below,above)
    const available=room<180?h-16:(top?above:below)
    box.style.width=Math.min(w-16,source.tagName==='SELECT'?Math.max(260,Math.min(r.width,460)):308)+'px'
    box.style.maxHeight=Math.min(368,available)+'px'
    box.style.left=Math.max(8,Math.min(w-box.offsetWidth-8,r.left))+'px'
    box.style.top=Math.max(8,Math.min(h-box.offsetHeight-8,top?r.top-8-box.offsetHeight:r.bottom+8))+'px'
  }
  function commit(value) {
    const {source}=state
    if (source.disabled || !source.isConnected) return close(false)
    const key=source.tagName==='SELECT'?'selectedIndex':'value'
    const before=source[key]
    source[key]=value
    close()
    if (before===source[key]) return
    for (const name of ['input','change']) source.dispatchEvent(new win.Event(name,{bubbles:true}))
  }
  function menu(s) {
    const {box,source}=s
    const items=Array.from(source.options).filter(o=>!o.hidden && !o.matches(':disabled') && !o.parentElement.hidden).map(o=>{
      const info=options.describe?.(source,o)||{}
      return {o,title:info.title||o.label,detail:info.detail||'',image:info.image,
        match:[o.label,o.value,info.title,info.detail,info.keywords].join(' ').toLowerCase()}
    })
    const list=node('div','yz-list')
    list.id=uid+'-list'
    list.setAttribute('role','listbox')
    list.setAttribute('aria-label',source.getAttribute('aria-label')||'可选项')
    const search=items.length>=8 || source.hasAttribute('data-yz-search') || options.searchable?.(source)
    const input=search?node('input','yz-search'):list
    if (search) {
      input.type='search'
      input.autocomplete='off'
      input.placeholder=source.dataset.yzSearch||'搜索选项'
      input.setAttribute('role','combobox')
      input.setAttribute('aria-label',input.placeholder)
      input.setAttribute('aria-expanded','true')
      input.setAttribute('aria-controls',list.id)
      input.oninput=()=>paint(true)
      box.append(input)
    } else list.tabIndex=0
    box.append(list)
    let view, index
    function highlight(next) {
      list.querySelector('.yz-cursor')?.classList.remove('yz-cursor')
      index=next
      const current=list.children[index]
      if (!current || !view.length) { input.removeAttribute('aria-activedescendant');return }
      current.classList.add('yz-cursor')
      input.setAttribute('aria-activedescendant',current.id)
      current.scrollIntoView({block:'nearest'})
    }
    function choose(i) {
      const item=view[i]
      if (!item || item.o.closest('select')!==source || item.o.hidden || item.o.matches(':disabled')) return
      commit(item.o.index)
    }
    function paint(filtered=false) {
      const term=search?input.value.toLowerCase().trim():''
      view=items.filter(x=>!term || x.match.includes(term))
      list.replaceChildren()
      if (!view.length) list.append(node('div','yz-empty',term?'没有匹配项，试试其他关键词':'暂无可选项'))
      view.forEach((row,i)=>{
        const item=node('div','yz-option')
        item.setAttribute('role','option')
        item.setAttribute('aria-selected',String(row.o.selected))
        item.id=uid+'-item-'+i
        if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(row.image||'')) {
          const img=node('img','yz-thumb')
          img.alt='';img.onerror=()=>img.remove();img.src=row.image;item.append(img)
        }
        const label=node('span','yz-label',row.title)
        if (row.detail) label.append(node('small','yz-detail',row.detail))
        item.append(label)
        item.onmousedown=e=>e.preventDefault()
        item.onclick=()=>choose(i)
        list.append(item)
      })
      position()
      highlight(filtered?0:Math.max(0,view.findIndex(t=>t.o.selected)))
    }
    paint()
    input.focus({preventScroll:true})
    s.keys=e=>{
      if (e.isComposing) return
      const k=e.key, n=view.length
      if (search && ['Home','End'].includes(k) && input.value && !e.ctrlKey) return
      if (k==='Enter'||(!search&&k===' ')) {e.preventDefault();choose(index);return}
      const next={ArrowDown:Math.min(n-1,index+1),ArrowUp:Math.max(0,index-1),Home:0,End:n-1}[k]
      if (Number.isInteger(next)) {e.preventDefault();highlight(next)}
    }
  }
  function calendar(s) {
    const {source,box}=s, today=iso(new Date())
    const valid=t=>(!source.min||t>=source.min)&&(!source.max||t<=source.max)
    const clamp=v=>source.max&&v>source.max?source.max:source.min&&v<source.min?source.min:v
    let cursor=parse(clamp(source.value||today))
    const nav=node('div','yz-nav'),month=node('b','yz-month'),grid=node('div','yz-grid'),bar=node('div','yz-bar')
    function button(label,name,action) {
      const b=node('button','yz-action',label)
      b.setAttribute('aria-label',name)
      b.onclick=action
      return b
    }
    function move(m,days=0) {
      const y=cursor.getFullYear(),i=cursor.getMonth()+m
      const day=Math.min(cursor.getDate(),new Date(y,i+1,0).getDate())
      cursor=parse(clamp(iso(new Date(y,i,day+days,12))))
      draw()
    }
    const prev=button('‹','上个月',()=>move(-1)),next=button('›','下个月',()=>move(1))
    nav.append(prev,month,next)
    if (!source.required) bar.append(button('清空','清空日期',()=>commit('')))
    for (const [n,label] of [[1,'昨天'],[0,'今天']]) {
      const d=parse(today);d.setDate(d.getDate()-n)
      if (valid(iso(d))) bar.append(button(label,label,()=>commit(iso(d))))
    }
    bar.append(button('关闭','关闭日历',()=>close()))
    box.append(nav,grid,bar)
    function draw() {
      const y=cursor.getFullYear(),m=cursor.getMonth()
      month.textContent=y+' 年 '+(m+1)+' 月'
      prev.disabled=!!source.min && iso(new Date(y,m,0))<source.min
      next.disabled=!!source.max && iso(new Date(y,m+1,1))>source.max
      grid.replaceChildren(...Array.from('一二三四五六日',c=>node('span','yz-week',c)))
      for(let i=0;i<(new Date(y,m,1).getDay()+6)%7;i++)grid.append(node('span',''))
      let current
      for(let n=1;n<=new Date(y,m+1,0).getDate();n++){
        const v=iso(new Date(y,m,n,12))
        const b=button(n,v,()=>commit(v))
        b.disabled=!valid(v)
        b.setAttribute('aria-pressed',String(source.value===v))
        if(v===today)b.setAttribute('aria-current','date')
        if(v===iso(cursor))current=b
        b.tabIndex=v===iso(cursor)?0:-1
        grid.append(b)
      }
      position()
      current?.focus({preventScroll:true})
    }
    draw()
    s.keys=e=>{
      if (!grid.contains(targetOf(e)))return
      const days={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key]
      if (days || ['PageUp','PageDown'].includes(e.key)) {
        e.preventDefault()
        if(days)move(0,days)
        else move(e.key==='PageUp'?-1:1)
      }
    }
  }
  function open(source) {
    if (state?.source===source) return close()
    close(false)
    const isMenu=source.tagName==='SELECT'
    const box=node('div','yz-pop '+(isMenu?'yz-options':'yz-calendar'))
    box.id=uid
    box.setAttribute('role','dialog')
    box.setAttribute('aria-label',source.getAttribute('aria-label')||(isMenu?'选择选项':'选择日期'))
    const prior=['aria-controls','aria-expanded'].map(k=>[k,source.getAttribute(k)])
    source.setAttribute('aria-expanded','true')
    source.setAttribute('aria-controls',uid)
    const observer=new win.MutationObserver(()=>{if(!source.isConnected||!box.isConnected||source.disabled||source.hidden)close(false)})
    observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','hidden']})
    const s=state={source,box,prior,observer}
    const modal=source.closest('dialog')
    const host=modal&&root.contains(modal)?modal:root
    if(box.showPopover)box.popover='manual'
    host.append(box)
    if(box.showPopover)box.showPopover()
    if(isMenu) menu(s)
    else calendar(s)
    position()
  }
  function eligible(t) {
    return t.matches?.(field) && root.contains(t) && !t.closest('[data-yz-native],.yz-pop') && !t.disabled && !t.readOnly
  }
  listen(doc,'pointerdown',e=>{
    if(state && !state.box.contains(targetOf(e)) && state.source!==targetOf(e))close()
  },true)
  listen(root,'mousedown',e=>{if(e.button===0&&eligible(targetOf(e)))e.preventDefault()},true)
  listen(root,'click',e=>{
    if (eligible(targetOf(e))) {e.preventDefault();open(targetOf(e))}
  },true)
  listen(doc,'keydown',e=>{
    if(state){
      if(e.isComposing)return
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
      if(e.key==='Tab' && state.source.tagName==='SELECT'){close();return}
      if(state.box.contains(targetOf(e)))state.keys?.(e)
    } else if(eligible(targetOf(e)) && !e.ctrlKey && !e.metaKey &&
      (['Enter',' ','F4'].includes(e.key)||((e.altKey||targetOf(e).tagName==='SELECT')&&['ArrowUp','ArrowDown'].includes(e.key)))){
      e.preventDefault();open(targetOf(e))
    }
  },true)
  listen(doc,'focusin',e=>{if(state&&!state.box.contains(targetOf(e))&&targetOf(e)!==state.source)close(false)},true)
  listen(doc,'close',e=>{if(state&&targetOf(e).contains(state.box)) close(false)},true)
  listen(doc,'scroll',e=>{if(state&&!state.box.contains(targetOf(e)))position()},true)
  listen(win,'resize',position)
  root.__yzControls={close,destroy(){close(false);controller.abort();root.classList.remove('yz-ui');delete root.__yzControls}}
  return root.__yzControls
}