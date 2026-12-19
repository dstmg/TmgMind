import { unzipSync } from 'fflate'
import type { Topic } from './layout'

export type Source = {
  name: string
  kind: string
  headers: string[]
  rows: string[][]
  notice?: string
  text?: string
  lines?: string[][]
  rowNumbers?: number[]
  headerAt?: number
  sheetNames?: string[]
  sheet?: number
}
const maxRows = 6500,
  maxCols = 96,
  MB = 1024 * 1024
const textOf = (v: unknown) =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''
function webLink(v: string) {
  if (!v || v.length > 2000) return ''
  try {
    const u = new URL(v.startsWith('//') ? 'https:' + v : v)
    if (/^https?:$/.test(u.protocol) && !u.username && !u.password) return u.href
  } catch {}
  return ''
}
const rowLimit = () => {
  throw Error('表格最多支持 6500 条数据，请分批导入')
}
const colLimit = () => {
  throw Error('表格最多支持 96 列，请先去掉无关列')
}
function decode(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gb18030').decode(bytes)
  }
}
function headerGuess(lines: string[][]) {
  if (
    /^(查询条件|筛选条件|报表条件)[：:]?$/.test(lines[0]?.[0]?.trim()) &&
    lines[1]?.filter(Boolean).length >= 2
  )
    return 1
  if (['节点名称', '节点序号', '父节点序号'].every((k) => lines[0].includes(k))) return 0
  let at = 0,
    best = 0
  for (const [i, row] of lines.slice(0, 35).entries()) {
    const keys = row.filter(Boolean)
    const known = keys.filter((k) => roleOf(k) !== 'skip').length
    // Do not infer a new header from a later product whose name looks like a field.
    if (i === 0 && known >= 2 && keys.length >= 2) return 0
    const score = known * 4 + Math.min(4, keys.length)
    if (i === 0 || ((known > 0 || lines[0].filter(Boolean).length < 2) && keys.length >= 2 && score > best)) {
      at = i
      best = score
    }
    if (known >= 2 && keys.length >= 2) break
  }
  return at
}
export function withHeader(source: Source, index: number): Source {
  const lines = source.lines ?? [source.headers, ...source.rows]
  if (index < 0)
    return { ...source, headerAt: -1, headers: lines[0].map((_, i) => '第 ' + (i + 1) + ' 列'), rows: lines }
  if (!lines[index]) throw Error('未找到这行表头')
  return { ...source, headerAt: index, headers: lines[index], rows: lines.slice(index + 1) }
}
function table(name: string, kind: string, lines: string[][], notice = '', rowNumbers?: number[]): Source {
  const valid = lines.filter((r) => r.some((s) => s?.trim()))
  if (rowNumbers && valid.length !== lines.length)
    rowNumbers = rowNumbers.filter((_, i) => lines[i].some((v) => v?.trim()))
  if (!valid.length) throw Error('没有非空单元格，请更换数据或工作表')
  if (valid.length > maxRows + 1) rowLimit()
  const width = Math.max(...valid.map((r) => r.length))
  if (width > maxCols) colLimit()
  const matrix = valid.map((r) =>
    Array.from({ length: width }, (_, i) => (kind === 'xlsx' ? (r[i] ?? '') : textOf(r[i]))),
  )
  return withHeader(
    { name, kind, headers: [], rows: [], lines: matrix, notice, rowNumbers },
    headerGuess(matrix),
  )
}
function separated(source: string, delimiter: string) {
  const lines: string[][] = []
  let quoted = false,
    row: string[] = [],
    value = ''
  for (let i = 0; i <= source.length; i++) {
    const c = source[i]
    if (quoted) {
      if (c == null) throw Error('表格中有未闭合的双引号')
      if (c !== '"') value += c
      else if (source[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = false
    } else if (!value && c === '"') quoted = true
    else if (c == null || c === delimiter || c === '\n' || c === '\r') {
      row.push(value.trim())
      if (row.length > maxCols) colLimit()
      value = ''
      if (c === delimiter) continue
      if (c === '\r' && source[i + 1] === '\n') i++
      if (row.some(Boolean)) lines.push(row)
      if (lines.length > maxRows + 1) rowLimit()
      row = []
    } else value += c
    if (value.length > 100000) throw Error('表格单元格内容过长')
  }
  return lines
}

// XML is parsed as inert data only. Never evaluate a formula or resolve an external relationship.
function workbook(name: string, bytes: Uint8Array, sheetIndex: number, onSheets?: (names: string[]) => void) {
  let total = 0
  const read = (paths: string[], limit: number) => {
    let count = 0
    return unzipSync(bytes, {
      filter: (f) => {
        if (++count > 12000) throw Error('Excel 文件条目过多')
        if (!paths.includes(f.name)) return false
        total += f.originalSize
        if (f.originalSize > limit * MB || total > 32 * MB)
          throw Error('Excel 工作表过大，请截取需要的列或复制粘贴')
        return true
      },
    })
  }
  const parse = (data?: Uint8Array) => {
    if (!data) return
    const body = decode(data)
    if (/<!DOCTYPE|<!ENTITY/i.test(body)) throw Error('无法读取包含外部声明的工作表')
    const dom = new DOMParser().parseFromString(body, 'application/xml')
    if (dom.getElementsByTagName('parsererror').length) throw Error('Excel 文件内容损坏')
    return dom
  }
  const elements = (v: Document | Element | undefined, tag: string) =>
    v ? Array.from(v.getElementsByTagNameNS('*', tag)) : []
  const book = 'xl/workbook.xml',
    rels = 'xl/_rels/workbook.xml.rels'
  const meta = read([book, rels], 1)
  const workbookMeta = parse(meta[book])
  const worksheets = elements(workbookMeta, 'sheet')
  const sheetNames = worksheets.map((s, i) => s.getAttribute('name') || '工作表 ' + (i + 1))
  if (!sheetNames.length) sheetNames.push('工作表 1')
  onSheets?.(sheetNames)
  if (!Number.isInteger(sheetIndex) || sheetIndex < 0 || sheetIndex >= sheetNames.length)
    throw Error('请选择有效的工作表')
  const first = worksheets[sheetIndex]
  const date1904 = /^(?:true|1)$/i.test(
    elements(workbookMeta, 'workbookPr')[0]?.getAttribute('date1904') || '',
  )
  const rid =
    first?.getAttribute('r:id') ||
    first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
  const relationship = elements(parse(meta[rels]), 'Relationship').find(
    (r) => rid && r.getAttribute('Id') === rid,
  )
  const target = relationship?.getAttribute('Target') ?? 'worksheets/sheet' + (sheetIndex + 1) + '.xml'
  const path = target.startsWith('/xl/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')
  if (
    !/^xl\/worksheets\/[^/\\]+\.xml$/i.test(path) ||
    relationship?.getAttribute('TargetMode') === 'External'
  )
    throw Error('请选择可用的本地工作表')
  const shared = 'xl/sharedStrings.xml',
    styles = 'xl/styles.xml'
  const parts = read([path, shared, styles], 24)
  const sheet = parse(parts[path])
  if (!sheet) throw Error('未找到当前工作表，请另存为 .xlsx')
  const strings = elements(parse(parts[shared]), 'si').map((si) =>
    elements(si, 't')
      .map((e) => e.textContent)
      .join(''),
  )
  const formats = parse(parts[styles])
  const widthById = new Map(
    elements(formats, 'numFmt').map((e) => [e.getAttribute('numFmtId'), e.getAttribute('formatCode') ?? '']),
  )
  const widths = elements(elements(formats, 'cellXfs')[0], 'xf').map((x) => {
    const id = x.getAttribute('numFmtId')
    const fmt = widthById.get(id) || ''
    if (id === '9' || id === '10' || /^[#0.,]+%$/.test(fmt)) return -1
    if (
      /^(14|15|16|17|22|27|28|29|30|31|34|35|36|50|51|52|53|54|55|56|57|58)$/.test(id || '') ||
      /y.*[md]|d.*[my]|m.*d/i.test(fmt.replace(/"[^"]*"|\[[^\]]+\]/g, ''))
    )
      return -2
    return /^0{2,60}$/.test(fmt) ? fmt.length : 0
  })
  const result: string[][] = []
  const rowNumbers: number[] = []
  let hasFormula = false,
    chars = 0
  for (const r of elements(elements(sheet, 'sheetData')[0], 'row')) {
    const row: string[] = []
    let next = 0
    for (const cell of elements(r, 'c')) {
      const col = cell
        .getAttribute('r')
        ?.match(/^[A-Za-z]+/)?.[0]
        .toUpperCase()
      const idx = col ? Array.from(col).reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0) - 1 : next
      next = idx + 1
      const type = cell.getAttribute('t')
      hasFormula ||= elements(cell, 'f').length > 0
      let v = elements(cell, 'v')[0]?.textContent ?? ''
      if (type === 'inlineStr')
        v = elements(cell, 't')
          .map((e) => e.textContent)
          .join('')
      else if (type === 's' && v !== '') v = strings[Number(v)] ?? ''
      else if (type === 'e') v = ''
      else if ((!type || type === 'n') && v !== '') {
        const width = widths[Number(cell.getAttribute('s'))] || 0
        if (width === -2 && Number.isFinite(+v) && +v >= 0 && +v < 2957000) {
          const day = Math.floor(+v)
          const stamp =
            Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : day < 60 ? 31 : 30) +
            86400000 * day
          v = new Date(stamp).toISOString().slice(0, 10)
        } else if (width === -1 && Number.isFinite(Number(v)))
          v = Number((Number(v) * 100).toPrecision(13)) + '%'
        else if (width > 0 && /^\d+$/.test(v)) v = v.padStart(width, '0')
      }
      if (!v.trim() && !((type === 'inlineStr' || type === 's') && v.length)) continue
      if (idx >= maxCols) colLimit()
      if ((chars += v.length) > 12 * MB) throw Error('Excel 文本总量过大，请分批导入')
      row[idx] = v
    }
    if (row.length) {
      result.push(row)
      rowNumbers.push(Number(r.getAttribute('r')) || result.length)
    }
    if (result.length > maxRows + 1) rowLimit()
  }
  return {
    ...table(name, 'xlsx', result, hasFormula ? '公式仅读取上次保存的计算结果。' : '', rowNumbers),
    sheet: sheetIndex,
    sheetNames,
  }
}

// Each plugin contributes only a small, explicit allowlist of product fields. Backups may also contain private preferences.
function plugin(name: string, input: any): Source {
  const rows: string[][] = []
  const put = (row: unknown[]) => {
    if (rows.length >= maxRows + 1) rowLimit()
    rows.push(row.map(textOf))
  }
  const doc = input?.format === 'tbmon-backup' ? input.data : input
  const cols = ['商品 ID', '标题', '平台', '店铺', '展示价', '商品链接', '主图', '备注']
  const note = (s: unknown, at: unknown, detail = '') =>
    [textOf(s) && '页面展示 ' + textOf(s), textOf(at) && '采集 ' + textOf(at), detail]
      .filter(Boolean)
      .join('\n')
  const fieldId = (v: unknown) => {
    if (typeof v === 'number' && !Number.isSafeInteger(v))
      throw Error('商品 ID 已超过数字精度，请用文本格式导出')
    return textOf(v)
  }
  const samples = doc?.format === 'journey-1' ? doc.samples : Array.isArray(doc?.products) ? [doc] : null
  if (Array.isArray(samples)) {
    put(['关键词', ...(samples.length > 1 ? ['采集批次'] : []), ...cols])
    for (const [i, s] of samples.entries()) {
      if (!Array.isArray(s?.products)) throw Error('搜索洞察备份缺少有效的商品列表')
      for (const p of s.products) {
        const sku = fieldId(p?.id)
        if (!sku && !textOf(p?.title)) continue
        const link =
          textOf(p.url) || (/^([1-9]\d{7,20})$/.test(sku) ? 'https://item.taobao.com/item.htm?id=' + sku : '')
        put([
          s.keyword || '未标记搜索词',
          ...(samples.length > 1 ? ['第 ' + (i + 1) + ' 批 ' + textOf(s.capturedAt).slice(0, 10)] : []),
          sku,
          p.title,
          p.platform,
          p.shop,
          p.price,
          link,
          p.imageUrl || p.gallery?.[0],
          note(p.salesText, s.capturedAt, textOf(p.categoryPath)),
        ])
      }
    }
    if (rows.length === 1) throw Error('搜索洞察快照没有可导入的商品')
    return table(
      name,
      '搜索洞察',
      rows,
      '按关键词分组，人数原文只写入备注。主图地址保存在本机，不发起网络请求。',
    )
  }
  if (doc?.items && doc?.stores && typeof doc.items === 'object' && typeof doc.stores === 'object') {
    const products = new Map<string, { entry: any; snap: any; shop: string }>()
    function collect(list: any, store = '') {
      if (!list || typeof list !== 'object') return
      for (const [key, p] of Object.entries<any>(list)) {
        if (!p || typeof p !== 'object' || !Array.isArray(p.snaps)) continue
        const id = fieldId(p.id) || key
        const snap = p.snaps.reduce((old: any, v: any) => (v && v.t >= (old.t ?? 0) ? v : old), {})
        const prev = products.get(id)
        if (!prev || (snap.t ?? 0) > (prev.snap.t ?? 0))
          products.set(id, { entry: p, snap, shop: textOf(p.shop) || store || prev?.shop || '' })
        else if (!prev.shop) prev.shop = textOf(p.shop) || store
        if (products.size > maxRows) rowLimit()
      }
    }
    collect(doc.items)
    for (const s of Object.values<any>(doc.stores)) collect(s?.products, textOf(s?.name))
    put(cols)
    for (const [id, { entry: p, snap, shop }] of products) {
      const when =
        typeof snap.t === 'number' && Math.abs(snap.t) < 8640000000000000
          ? new Date(snap.t).toISOString()
          : ''
      put([
        id,
        snap.title || p.title,
        p.platform || '淘宝',
        shop,
        snap.price,
        p.url || snap.url,
        snap.img || p.img || p.detailArchive?.images?.[0],
        note(snap.salesText, when),
      ])
    }
    if (rows.length === 1) throw Error('淘宝监控备份中没有可用的商品快照')
    return table(
      name,
      '淘宝监控',
      rows,
      '按商品 ID 取最近一次快照，仅导入商品档案。销量展示保存在备注，主图只保留地址。',
    )
  }
  const list = Array.isArray(doc) ? doc : doc?.title && doc?.id != null ? [doc] : []
  if (!list.length || list.some((p: any) => !p || typeof p !== 'object' || Array.isArray(p)))
    throw Error('请使用搜索洞察快照、淘宝监控备份或 JSON 表格')
  if (list.length > maxRows) rowLimit()
  const keys = new Set<string>()
  for (const entry of list)
    for (const k of Object.keys(entry)) {
      if (typeof entry[k] === 'string' || typeof entry[k] === 'number') keys.add(k)
      if (keys.size > maxCols) colLimit()
    }
  put([...keys])
  for (const p of list)
    put([...keys].map((k) => (/^(?:id|sku|itemId|productId|商品ID)$/i.test(k) ? fieldId(p[k]) : p[k])))
  return table(name, 'json', rows)
}

export async function readSource(
  input: File | string,
  sheetIndex = 0,
  onSheets?: (names: string[]) => void,
): Promise<Source> {
  const file = typeof input === 'string' ? undefined : input
  const name = file?.name || '剪贴板'
  if (file && file.size > 32 * MB) throw Error('文件超过 32 MB，请缩小范围或分批粘贴')
  if (/\.xls$/i.test(name)) throw Error('请先将 .xls 另存为 .xlsx，或直接复制表格内容')
  if (file && /\.xlsx$/i.test(name))
    return workbook(name, new Uint8Array(await file.arrayBuffer()), sheetIndex, onSheets)
  const text = (
    typeof input === 'string' ? input : decode(new Uint8Array(await input.arrayBuffer()))
  ).replace(/^\uFEFF/, '')
  if (!text.trim()) throw Error('内容为空')
  if (/\.json$/i.test(name) || /^\s*(?:\{|\[\s*\{)/.test(text)) {
    let obj
    try {
      obj = JSON.parse(text)
    } catch {
      if (/\.json$/i.test(name)) throw Error('JSON 文件格式错误')
    }
    if (obj !== undefined) return plugin(name, obj)
  }
  if (text.length > 12 * MB) throw Error('文本过大，请分批粘贴')
  // Some exports begin with a title and a date before the row containing field names.
  const sample = text
    .trimStart()
    .split(/\r?\n/, 20)
    .map((s) => s.replace(/"(?:[^"]|"")*"/g, ''))
  const first = sample[0]
  const csv = /\.csv$/i.test(name),
    tsv = /\.tsv$/i.test(name)
  const score = (delim: string) => sample.reduce((n, s) => n + (s.includes(delim) ? 1 : 0), 0)
  const delim =
    tsv || (!csv && score('\t')) || (!score(',') && score('\t')) ? '\t' : score(';') > score(',') ? ';' : ','
  if (
    !csv &&
    !tsv &&
    (/\.(md|markdown)$/i.test(name) || !score(delim) || /^(?:[-*+]|#{1,6}|\d+\.)\s/.test(first))
  )
    return { name, kind: 'markdown', text, headers: [], rows: [] }
  return table(name, delim === '\t' ? 'tsv' : 'csv', separated(text, delim))
}

const fields: [string, RegExp][] = [
  ['platform', /^(平台|平台名称|platform)$/],
  [
    'sku',
    /^(id|sku|skuid|itemid|productid|商品id|商品编号|宝贝id|货号|商品编码|规格编码|规格id|规格编号|商品货号|sku编码|商品sku|编码)$/,
  ],
  ['shop', /^(店铺|店铺名称|店铺名|商家|商铺|shop|store|shopname)$/],
  [
    'title',
    /^(商品|宝贝|宝贝名称|商品名称|商品名|商品信息|相关搜索词|类目名称|推广名称|节点名称|标题|名称|商品标题|宝贝标题|标题名称|主题|节点|名称标题|title|item|name|product|productname|producttitle)$/,
  ],
  [
    'url',
    /^(链接|商品链接|商品网址|宝贝链接|宝贝详情链接|网址|url|link|itemurl|producturl|商品url|商品地址)$/,
  ],
  [
    'imageUrl',
    /^(主图|主图链接|主图地址|图片链接|商品主图|主图url|图片url|图片地址|imageurl|image|img|picurl)$/,
  ],
  ['point', /^(核心卖点|卖点|point|sellingpoint)$/],
  ['price', /^(价格|现价|展示价|售价|页面展示价|到手价|单价|最近价格|券后价|商品价格|商品售价|price)$/],
  ['sales', /^(销量|月销|月销量|商品销量|销售数量|sales|成交件数|支付件数|件数)$/],
  ['cost', /^(商品成本|成本|货品成本|单件成本|进货价|成本价|采购价|cost)$/],
  ['shipping', /^(运费|快递费|物流费|shipping)$/],
  ['pack', /^(包装费|包装|包装成本|pack)$/],
  ['promo', /^(单件推广费|单件广告费|单件投放费|promo)$/],
  ['fee', /^(费率|平台费率|佣金率|扣点|平台扣点|fee)%?$/],
  [
    'spend',
    /^(花费|推广费|广告费|推广花费|消耗|推广消耗|总花费|广告花费|广告消耗|推广费用|广告费用|投放金额|spend|adspend)$/,
  ],
  [
    'revenue',
    /^(成交金额|总成交金额|成交额|交易额|引导成交金额|归因成交金额|归因成交额|销售额|gmv|revenue)$/,
  ],
  ['date', /^(日期|时间|统计日期|统计时间|下单时间|数据日期|date|day)$/],
  ['impressions', /^(展现量|曝光量|展现次数|曝光次数|展现|曝光|impressions)$/],
  ['clicks', /^(点击次数|点击量|点击数|点击|clicks)$/],
  ['visitors', /^(商品访客数|店铺访客数|访客数|访客|uv|visitors)$/],
  ['orders', /^(订单数|支付订单数|成交笔数|总成交笔数|支付笔数|orders)$/],
  ['paid', /^(支付金额|全店支付金额|商品支付金额|paid)$/],
  ['raw', /^(数量|搜索人气|规格名称|规格信息|成交花费|推广直接roi|直接引导成交金额|实际投产比|投产比|roi)$/],
  // 指数、成品比率和带周期的计数只能作来源参考，避免同实际数量或不同日期相加。
  [
    'raw',
    /^(展现指数|搜索指数|点击指数|老客指数|新客指数|竞争力|竞争指数|平均出价|流量排名|点击率|加购率|转化率|成交转化率|下单转化率|支付转化率|支付买家数|支付单量占比|支付单量环比增速|支付金额占比|支付金额环比增速|动销商品环比增速|(?:昨日|上月|\d{1,2}月)(?:搜索次数|搜索uv|曝光件次|搜索商品数|点击pv|点击uv))%?$/,
  ],
  ['title', /^(地域名称|地区名称|品牌名称|人群名称)$/],
  ['target', /^(目标|目标投产比|目标roi|目标投产|targetroi|target)$/],
  ['tag', /^(标签|标记|tag|tags)$/],
  ['keyword', /^(关键词|搜索词|关键字|词|查询词|关键词名称|keyword|query)$/],
  [
    'level',
    /^(类目|类目路径|品类|分类|类目名|分组|组别|类别|词类|词组|关键词分类|词根|组|采集批次|推广渠道|渠道|推广计划|计划|计划名称|推广单元|单元|推广方案|层级\d*|第?[一二三四五六七八九十\d]+级.*|level\d*|category|group|campaign|channel)$/,
  ],
  [
    'note',
    /^(备注|说明|描述|详情|人数原文|原文|付款人数|收货人数|销量展示|采集时间|最近读取时间|note|notes|salestext|description)$/,
  ],
]
const keyOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\s_：:-]+/g, '')
    .replace(/[（(](?:元|件|%|％|人民币|次|人|条|rmb|¥|￥)[）)]$/, '')
function roleOf(s: string) {
  const key = keyOf(s)
  return fields.find(([, pattern]) => pattern.test(key))?.[0] || 'skip'
}
const multiple = ['skip', 'title', 'level', 'tag', 'keyword', 'note', 'raw']
export function duplicate(roles: string[]) {
  return roles.find((k, i) => !multiple.includes(k) && roles.indexOf(k) !== i)
}
export function mapping(headers: string[]) {
  const keys = headers.map(keyOf)
  const roles = headers.map(roleOf)
  const warnings: string[] = []
  const priority: Record<string, string[]> = {
    sku: [
      '商品id',
      '宝贝id',
      'itemid',
      'productid',
      '商品编码',
      '商品编号',
      'sku',
      'skuid',
      'sku编码',
      '规格编码',
      '商品货号',
      '货号',
      'id',
    ],
    revenue: [
      '归因成交金额',
      '归因成交额',
      '总成交金额',
      '引导成交金额',
      '成交金额',
      '成交额',
      '交易额',
      '销售额',
      'gmv',
    ],
    spend: ['总花费', '推广消耗', '广告消耗', '推广花费', '广告花费', '花费', '消耗'],
    orders: ['总成交笔数', '成交笔数', '订单数'],
    price: ['到手价', '券后价', '售价', '商品售价', '商品价格', '价格'],
  }
  for (const role of new Set(roles)) {
    if (multiple.includes(role)) continue
    const matches = roles.flatMap((v, i) => (v === role ? [i] : []))
    if (matches.length < 2) continue
    const rank = (i: number) => {
      const pos = priority[role]?.indexOf(keys[i]) ?? -1
      return pos < 0 ? 999 : pos
    }
    matches.sort((a, b) => rank(a) - rank(b))
    const best = matches[0]
    const ambiguous = rank(best) === rank(matches[1])
    for (const i of matches) if (i !== best || ambiguous) roles[i] = 'raw'
    const range = matches.map((i) => i + 1).join('、')
    warnings.push(
      ambiguous
        ? '第 ' + range + ' 列含义相近，暂存备注，请指定用途'
        : '第 ' + range + ' 列用途相同，优先用「' + headers[best] + '」，其余存备注',
    )
  }
  if (!roles.some((k) => ['title', 'sku', 'keyword', 'level', 'shop', 'date'].includes(k))) {
    const i = roles.indexOf('skip')
    if (i >= 0) {
      roles[i] = 'title'
      warnings.push('暂用第 ' + (i + 1) + ' 列作为节点名称，请核对')
    }
  }
  return { roles, warnings }
}
export function suggest(headers: string[]) {
  return mapping(headers).roles
}
export function isTotal(row: string[], roles: string[]) {
  return row.some(
    (v, i) =>
      (i < 2 || ['date', 'title', 'level', 'keyword', 'shop', 'sku'].includes(roles[i])) &&
      /^(?:(?:本页|全部|全店|本组|本日|本月|总|店铺|分类|数据|报表)?(?:汇总|总计|合计|小计)|共计|grand\s*total|total|subtotal)\s*[:：]?(?:\s*[（(]\d+\s*(?:项|行|条|个)?[）)])?$/i.test(
        textOf(v),
      ),
  )
}
function metricDate(raw: string) {
  const match = raw.match(
    /^(\d{4})[.\-/年]?(\d{1,2})[.\-/月]?(\d{1,2})(?:日)?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/,
  )
  if (!match) return
  const [, year, month, day] = match
  const iso = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0')
  const dt = new Date(iso + 'T00:00:00Z')
  if (Number.isFinite(+dt) && dt.toISOString().startsWith(iso)) return iso
}
export type ImportStats = {
  totals: number
  skipped: number
  repeats: number
  merged: number
  raw: number
  used: number
}
export function blankStats(): ImportStats {
  return { totals: 0, skipped: 0, repeats: 0, merged: 0, raw: 0, used: 0 }
}
type RowOptions = { headers?: string[]; totals?: boolean; merge?: boolean; stats?: ImportStats }
const make = (t: string): Topic => ({ id: crypto.randomUUID(), t, c: [] })
function ensureTopic(t: Topic) {
  if (t.t.length > 10000 || (t.note?.length ?? 0) > 100000 || (t.tag?.length ?? 0) > 2000)
    throw Error('有节点文字过长，请拆分后再导入')
}
function numeric(raw: string, key: string, row: number, col: number) {
  if (!raw || /^(?:--?|—|\/|n\/?a|未知|未读取|未提供|无|暂无|null)$/i.test(raw)) return
  const s = raw
    .replace(/^[￥¥$]\s*/, '')
    .replace(/(?:元|件|单)$/, '')
    .trim()
  const field = (key === 'fee' ? s.replace(/[%％]$/, '') : s).replace(/^\./, '0.')
  if (!/^(?:\d{1,3}(?:[,，]\d{3})+|\d+)(?:\.\d+)?(?:万|亿)?$/.test(field))
    throw Error('数据第 ' + row + ' 行、第 ' + col + ' 列不是有效非负金额或数值，请检查列用途')
  const v = Number(field.replace(/[,，]/g, '').replace(/万$/, 'e4').replace(/亿$/, 'e8'))
  if (key === 'fee' ? v >= 100 : v > 1e10) throw Error('数据第 ' + row + ' 行、第 ' + col + ' 列数值过大')
  return v
}

export function rowsToTopics(rows: string[][], roles: string[], options: RowOptions = {}): Topic[] {
  if (rows.length > maxRows) rowLimit()
  if (roles.length > maxCols) colLimit()
  const conflict = duplicate(roles)
  if (conflict)
    throw Error(
      '第 ' +
        roles.flatMap((v, i) => (v === conflict ? [i + 1] : [])).join('、') +
        ' 列用途冲突，请仅保留一列，其余可改为备注',
    )
  const stats = options.stats ?? blankStats()
  const root = make(''),
    groups = new Map<string, Topic>(),
    ids = new Map<string, Topic>()
  const hierarchy = roles.flatMap((k, i) => (['level', 'keyword', 'shop', 'date'].includes(k) ? [i] : []))
  const carried: string[] = []
  const unnamed = new Set<string>()
  let count = 0
  const child = (parent: Topic, t: string) => {
    if (++count > maxRows) throw Error('超过 6500 个节点，请缩小导入范围')
    const node = make(t)
    ensureTopic(node)
    parent.c.push(node)
    return node
  }
  for (const [index, row] of rows.entries()) {
    if (isTotal(row, roles)) {
      stats.totals++
      if (!options.totals) continue
    }
    if (!row.some((v, i) => roles[i] && roles[i] !== 'skip' && textOf(v))) {
      stats.skipped++
      continue
    }
    stats.used++
    const metrics: NonNullable<Topic['metrics']> = {}
    const extra: Partial<Topic> = {},
      product: NonNullable<Topic['product']> = {},
      ad: NonNullable<Topic['ad']> = {}
    const labels: string[] = [],
      tags: string[] = [],
      notes: string[] = []
    let parent = root
    for (const [j, col] of hierarchy.entries()) {
      // 普通层级允许空白延续。日期同时决定每日趋势和跨日刷新，不能借用上一行。
      const name = textOf(row[col]) || (roles[col] === 'date' ? '日期缺失' : '')
      if (name && name !== carried[j]) {
        carried.length = j
        carried.push(name)
      }
      const part = carried[j]
      if (!part) continue
      if (roles[col] === 'shop') product.shop = part
      if (roles[col] === 'date') {
        const iso = metricDate(part)
        if (iso) metrics.date = iso
      }
      const key = parent.id + ':' + part
      if (!groups.has(key)) groups.set(key, child(parent, part))
      parent = groups.get(key)!
    }
    for (const [i, role] of roles.entries()) {
      const v = textOf(row[i])
      if (!v) continue
      const record = () => notes.push((options.headers?.[i] || '第 ' + (i + 1) + ' 列') + ' · ' + v)
      if (
        [
          'sales',
          'spend',
          'revenue',
          'target',
          'price',
          'cost',
          'promo',
          'fee',
          'pack',
          'shipping',
          'impressions',
          'clicks',
          'visitors',
          'orders',
          'paid',
        ].includes(role) &&
        ((/[~～—至≥≤><+]|[0-9]\s*[-–]\s*[0-9]/.test(v) && !/^[=+\-]/.test(v)) ||
          (/^(?:[\u4e00-\u9fff]{1,18}|[a-zA-Z]{1,15})$/.test(v) &&
            !/^(?:n\/?a|未知|未读取|未提供|无|暂无|null)$/i.test(v)))
      ) {
        record()
        stats.raw++
        continue
      }
      switch (role) {
        case 'raw':
          record()
          break
        case 'impressions':
        case 'clicks':
        case 'visitors':
        case 'orders':
        case 'paid': {
          const value = numeric(v, role, index + 1, i + 1)
          if (value != null) metrics[role] = value
          break
        }
        case 'title':
          labels.push(v)
          break
        case 'tag':
          tags.push(v)
          break
        case 'note':
          notes.push(v)
          break
        case 'platform':
        case 'point':
          product[role] = v.slice(0, 2000)
          break
        case 'sku':
          if (/^\d+(?:\.\d*)?e\+?\d+$/i.test(v))
            throw Error('数据第 ' + (index + 1) + ' 行编号为科学计数法，请使用文本格式')
          product.sku = v
            .replace(/^'(?=\d+$)/, '')
            .replace(/^="(\d+)"$/, '$1')
            .slice(0, 2000)
          break
        case 'url':
        case 'imageUrl': {
          const addr = webLink(v)
          if (!addr) notes.push(v)
          else if (role === 'url') extra.url = addr
          else product.imageUrl = addr
          break
        }
        case 'spend':
        case 'revenue':
        case 'target': {
          const value = numeric(v, role, index + 1, i + 1)
          if (value != null) ad[role] = value
          break
        }
        case 'price':
        case 'cost':
        case 'sales':
        case 'pack':
        case 'shipping':
        case 'promo':
        case 'fee': {
          if (role === 'sales' && /[+付买收超售销]/.test(v)) {
            notes.push('销量原文 ' + v)
            break
          }
          const value = numeric(v, role, index + 1, i + 1)
          if (value != null) product[role] = value
          break
        }
      }
    }
    if (Object.keys(product).some((k) => k !== 'shop') || (product.shop && labels.length))
      extra.product = product
    if (Object.keys(ad).length) extra.ad = ad
    if (Object.keys(metrics).length) extra.metrics = metrics
    if (notes.length) extra.note = notes.join('\n')
    if (tags.length) extra.tag = tags.join('、')
    const title = labels.join(' · ') || product.sku
    if (!title) {
      if (parent === root) throw Error('请给数据第 ' + (index + 1) + ' 行指定名称、层级、关键词或商品 ID')
      if (!Object.keys(extra).length) continue
    }
    // Separate spend records even if their product IDs match. For snapshots, deduplicate only in the same branch.
    const id =
      product.sku && !extra.ad && !extra.metrics
        ? JSON.stringify([parent.id, product.platform, product.sku])
        : ''
    const previous = id ? ids.get(id) : null
    if (previous) stats.repeats++
    if (previous && options.merge) {
      stats.merged++
      previous.product = { ...product, ...previous.product }
      previous.url ??= extra.url
      if (extra.note && extra.note !== previous.note)
        previous.note = [previous.note, extra.note].filter(Boolean).join('\n')
      ensureTopic(previous)
      continue
    }
    const node = child(parent, title || '明细 ' + (parent.c.length + 1))
    Object.assign(node, extra)
    ensureTopic(node)
    if (!title) unnamed.add(node.id)
    if (id && !previous) ids.set(id, node)
  }
  // A channel row without a product name lives on the channel; repeated channel rows remain individually editable.
  for (const branch of groups.values())
    if (branch.c.length === 1 && unnamed.has(branch.c[0].id)) {
      const { id, t, ...data } = branch.c[0]
      Object.assign(branch, data)
    }
  return root.c
}

export function markdownTopics(source: string): Topic[] {
  if (source.length > 1000000) throw Error('文字过多，请分批粘贴')
  const text = source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trimEnd()
    .replace(/^\s*\x60\x60\x60(?:md|markdown|text)?[ \t]*\n([\s\S]+?)\n\s*\x60\x60\x60\s*$/i, '$1')
  const lines = text.split('\n')
  const root = make('')
  const sections = [{ depth: 0, node: root }],
    stack: { indent: number; node: Topic }[] = []
  let previous: Topic | undefined,
    count = 0,
    code = ''
  const hasTitles = lines.some((s) => /^ {0,3}#{1,6}\s/.test(s))
  const hasList = lines.some((s) => /^\s*(?:[-*+]|\d+[.)、])\s/.test(s))
  function add(parent: Topic, label: string) {
    if (++count > maxRows || sections.length + stack.length > 96) throw Error('大纲的节点数或层级超限')
    const n = make('')
    const task = label.match(/^\[([ xX])\]\s*(.*)$/)
    if (task) {
      label = task[2]
      n.task = task[1] !== ' '
    }
    if (label.length > 10000) throw Error('节点标题过长')
    const inline = label
      .replace(/!?\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, (match, t, url) => {
        const addr = webLink(url)
        if (!addr || n.url) return match
        n.url = addr
        return t
      })
      .replace(/(~~|\x60)(.+?)\1/g, '$2')
      .trim()
    let removed = 0
    n.t =
      inline.replace(/(\*\*|__|\*)([^*]+?)\1/g, (whole, mark, value, offset) => {
        const start = offset - removed
        removed += whole.length - value.length
        ;(n.runs ??= []).push({
          start,
          end: start + value.length,
          ...(mark === '*' ? { italic: true } : { bold: true }),
        })
        return value
      }) || '未命名'
    ensureTopic(n)
    parent.c.push(n)
    previous = n
    return n
  }
  function note(s: string) {
    if (!previous) {
      add(root, s)
      return
    }
    previous.note = (previous.note ? previous.note + '\n' : '') + s
    ensureTopic(previous)
  }
  for (const raw of lines) {
    const s = raw.trim()
    if (!s) continue
    if (code) {
      if (s.startsWith(code)) code = ''
      else note(raw)
      continue
    }
    if (/^(\x60\x60\x60|~~~)/.test(s)) {
      code = s.slice(0, 3)
      continue
    }
    if (/^(?:---+|\*\*\*+|___+)$/.test(s)) continue
    const title = s.match(/^(#{1,6})\s+(.+)$/)
    if (title) {
      const depth = title[1].length
      while (sections.at(-1)!.depth >= depth) sections.pop()
      stack.length = 0
      sections.push({ depth, node: add(sections.at(-1)!.node, title[2].replace(/\s+#+$/, '')) })
      continue
    }
    if (s.startsWith('>')) {
      note(s.replace(/^>\s*/, ''))
      continue
    }
    const list = s.match(/^(?:[-*+]\s+|\d+(?:[.)]\s+|、\s*)|[一二三四五六七八九十]+、\s*)(.+)$/)
    const indent = raw.match(/^\s*/)?.[0].replace(/\t/g, '  ').length ?? 0
    if (!list && !/^\[[ xX]\]/.test(s) && previous && (hasTitles || (hasList && indent > 0))) {
      note(s)
      continue
    }
    while (stack.length && stack.at(-1)!.indent >= indent) stack.pop()
    const parent = stack.at(-1)?.node ?? sections.at(-1)!.node
    const n = add(parent, list?.[1] || s)
    stack.push({ indent, node: n })
  }
  if (!root.c.length) throw Error('没有识别到可插入的文字')
  return root.c
}
