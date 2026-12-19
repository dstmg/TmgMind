import { strToU8, zipSync } from 'fflate'
import { evaluated, validDate } from './metrics.ts'
import type { Doc, Page } from './data'
import type { Topic, Sample } from './layout'

type Value = string | number | undefined
type Details = Record<string, Value>
const nsm = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const nsr = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const nsp = 'http://schemas.openxmlformats.org/package/2006'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const xml = (text: string) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + text)
const escape = (str: string) =>
  str
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '�')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\r', '&#13;')

// XML text cells are literal, including =, +, @ and long or zero-padded numeric IDs. No formulas or linked images.
function cell(ref: string, v: Value, style = 0) {
  if (v == null || v === '') return ''
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw Error('Excel 单元格 ' + ref + ' 的数值无效')
    return '<c r="' + ref + '" s="' + style + '"><v>' + (style === 4 ? v / 100 : v) + '</v></c>'
  }
  if (v.length > 32767) throw Error('Excel 单元格 ' + ref + ' 超过 32767 字，请先缩短')
  return (
    '<c r="' +
    ref +
    '" s="' +
    style +
    '" t="inlineStr"><is><t xml:space="preserve">' +
    escape(v) +
    '</t></is></c>'
  )
}
const styles = xml(
  '<styleSheet xmlns="' +
    nsm +
    '">' +
    '<fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2878F8"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
    [0, 0, 49, 4, 10]
      .map(
        (fmt, i) =>
          '<xf numFmtId="' +
          fmt +
          '" fontId="' +
          (i === 1 ? 1 : 0) +
          '" fillId="' +
          (i === 1 ? 2 : 0) +
          '" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1" applyNumberFormat="1">' +
          '<alignment vertical="center"' +
          (i === 2 ? ' wrapText="1"' : '') +
          '/></xf>',
      )
      .join('') +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
)

const productText = {
  sku: '商品ID',
  shop: '店铺',
  platform: '平台',
  point: '卖点',
  imageUrl: '主图链接',
} as const
const productValues = {
  price: '到手价',
  sales: '销量',
  cost: '商品成本',
  pack: '包装费',
  shipping: '运费',
  promo: '单件推广费',
  fee: '平台费率 (%)',
} as const
const adValues = { spend: '推广花费', revenue: '归因成交金额', target: '目标投产比' } as const
const metricValues = {
  impressions: '展现量',
  clicks: '点击量',
  visitors: '访客数',
  orders: '订单数',
  paid: '全店支付金额',
} as const
const sampleKeys = [...Object.keys(metricValues), 'price', 'sales', 'spend', 'revenue'] as (keyof Omit<
  Sample,
  'date'
>)[]
function historyData(samples: unknown) {
  if (!Array.isArray(samples) || samples.length > 30) throw Error('历史记录需要为最多 30 条的日期明细')
  return samples.map((s) => {
    if (!s || !validDate(s.date)) throw Error('历史记录包含无效日期')
    const day: Sample = { date: s.date }
    for (const key of sampleKeys)
      if (s[key] != null) {
        if (!Number.isFinite(s[key]) || s[key] < 0 || s[key] > 1e15) throw Error('历史记录包含无效数值')
        day[key] = s[key]
      }
    return day
  })
}
const widths: Record<string, number> = {
  节点名称: 37,
  层级路径: 22,
  商品ID: 25,
  店铺: 22,
  卖点: 30,
  描述: 32,
  备注: 43,
  商品链接: 34,
  主图链接: 34,
  自定义公式: 28,
  历史记录: 32,
}
const money = new Set([
  '商品成本',
  '到手价',
  '包装费',
  '运费',
  '单件推广费',
  '推广花费',
  '归因成交金额',
  '全店支付金额',
])
function details(n: Topic, id: number, parent: number | undefined, path: string): Details {
  const m = n.metrics,
    value = evaluated(n)
  const out: Details = {
    节点名称: n.t,
    节点序号: id,
    父节点序号: parent,
    层级路径: path,
    任务状态: n.task == null ? undefined : n.task ? '已完成' : '未完成',
    负责人: n.owner,
    截止日期: n.due,
    优先级: n.priority == null ? undefined : ['未指定', '高', '中', '低'][n.priority],
    '进度 (%)': n.progress,
    日期: m?.date,
  }
  function assign<K extends string>(map: Record<K, string>, obj?: Partial<Record<NoInfer<K>, Value>>) {
    if (obj) for (const key in map) out[map[key]] = obj[key]
  }
  assign(productText, n.product)
  assign(productValues, n.product)
  assign(adValues, n.ad)
  assign(metricValues, m)
  Object.assign(out, {
    指标名称: m?.label,
    自定义公式: m?.formula,
    显示百分比: m?.percent == null ? undefined : m.percent ? '是' : '否',
    [m?.percent ? '公式结果 (%)' : '公式结果']: value == null ? undefined : m?.percent ? value * 100 : value,
    标签: n.tag,
    描述: n.desc,
    商品链接: n.url,
    历史记录: m?.history?.length ? JSON.stringify(historyData(m.history)) : undefined,
  })
  // A note can contain up to 100000 UTF-16 code units. Never split surrogate pairs across cells.
  let rest = n.note || ''
  for (let i = 1; rest; i++) {
    const cut = /[\uD800-\uDBFF]/.test(rest.charAt(31999)) ? 31999 : 32000
    out[i === 1 ? '备注' : '备注续' + i] = rest.slice(0, cut)
    rest = rest.slice(cut)
  }
  return out
}

function worksheet(page: Page) {
  const rows: Details[] = []
  const headers = new Set(['节点名称', '节点序号', '父节点序号', '层级路径'])
  function visit(n: Topic, path: string, parent?: number) {
    const id = rows.length + 1
    const row = details(n, id, parent, path)
    rows.push(row)
    for (const [k, v] of Object.entries(row)) if (v != null && v !== '') headers.add(k)
    n.c.forEach((c, i) => visit(c, path + '.' + (i + 1), id))
  }
  visit(page.root, '1')
  const names = Array.from(headers)
  const letters = names.map(
    (_, i) =>
      (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26)),
  )
  const range = 'A1:' + letters.at(-1) + (rows.length + 1)
  const cols = names
    .map(
      (h, i) =>
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        (widths[h] ?? (h.startsWith('备注') ? 43 : 16)) +
        '" customWidth="1"/>',
    )
    .join('')
  const data = rows
    .map((r, i) => {
      const idx = i + 2
      const cells = names
        .map((h, j) => {
          const v = r[h],
            style = typeof v === 'string' ? 2 : money.has(h) ? 3 : h.endsWith('(%)') ? 4 : 0
          return cell(letters[j] + idx, v, style)
        })
        .join('')
      return '<row r="' + idx + '">' + cells + '</row>'
    })
    .join('')
  return xml(
    '<worksheet xmlns="' +
      nsm +
      '"><dimension ref="' +
      range +
      '"/>' +
      '<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="22"/><cols>' +
      cols +
      '</cols><sheetData><row r="1" ht="26" customHeight="1">' +
      names.map((h, i) => cell(letters[i] + '1', h, 1)).join('') +
      '</row>' +
      data +
      '</sheetData><autoFilter ref="' +
      range +
      '"/></worksheet>',
  )
}
function sheetName(name: string, used: Set<string>) {
  const base =
    name
      .replace(/[\\/?*:[\]\x00-\x1f\ufffe\uffff]/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '')
      .trim() || '画布'
  for (let index = 1; ; index++) {
    const suffix = index === 1 ? '' : ' (' + index + ')'
    const text =
      base
        .slice(0, 31 - suffix.length)
        .replace(/[\uD800-\uDBFF]$/, '')
        .trimEnd()
        .replace(/'+$/, '') + suffix
    const key = text.toLowerCase()
    if (!used.has(key) && key !== 'history') {
      used.add(key)
      return text
    }
  }
}
export function exportExcel(doc: Doc): Blob {
  const pages = [doc, ...(doc.pages || [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
  const files: Record<string, Uint8Array> = { 'xl/styles.xml': styles }
  const used = new Set<string>()
  let sheets = '',
    rels = '',
    types = ''
  function add(path: string, rel: string, kind: string, id: string) {
    rels += '<Relationship Id="' + id + '" Type="' + nsr + '/' + rel + '" Target="' + path + '"/>'
    types += '<Override PartName="/xl/' + path + '" ContentType="' + mime + kind + '+xml"/>'
  }
  pages.forEach((p, j) => {
    const i = j + 1,
      id = 'rId' + i,
      path = 'worksheets/sheet' + i + '.xml'
    const label = sheetName(p.title || p.root.t || '画布 ' + i, used)
    sheets += '<sheet name="' + escape(label) + '" sheetId="' + i + '" r:id="' + id + '"/>'
    files['xl/' + path] = worksheet(p)
    add(path, 'worksheet', 'worksheet', id)
  })
  add('styles.xml', 'styles', 'styles', 'rStyles')
  files['xl/workbook.xml'] = xml(
    '<workbook xmlns="' +
      nsm +
      '" xmlns:r="' +
      nsr +
      '"><bookViews><workbookView activeTab="' +
      pages.indexOf(doc) +
      '"/></bookViews><sheets>' +
      sheets +
      '</sheets></workbook>',
  )
  files['xl/_rels/workbook.xml.rels'] = xml(
    '<Relationships xmlns="' + nsp + '/relationships">' + rels + '</Relationships>',
  )
  files['_rels/.rels'] = xml(
    '<Relationships xmlns="' +
      nsp +
      '/relationships"><Relationship Id="rId1" Type="' +
      nsr +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  )
  files['[Content_Types].xml'] = xml(
    '<Types xmlns="' +
      nsp +
      '/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/>' +
      types +
      '</Types>',
  )
  return new Blob([zipSync(files, { level: 6 })], { type: mime + 'sheet' })
}

/** Restore only the user-facing values, with new IDs. Handles spreadsheet sorting independently of parent order. */
export function restoreOutline(rows: string[][], headers: string[]): Topic[] {
  if (!rows.length || rows.length > 6500) throw Error('导图表格需要 1 至 6500 行数据')
  const index = new Map<string, number>()
  for (const [i, h] of headers.entries()) {
    if (!h.trim()) continue
    if (index.has(h.trim())) throw Error('导图表格包含重复列名，请检查表头')
    index.set(h.trim(), i)
  }
  for (const k of ['节点名称', '节点序号', '父节点序号'])
    if (!index.has(k)) throw Error('缺少导图列「' + k + '」')
  type Entry = { node: Topic; parent: string }
  const nodes = new Map<string, Entry>(),
    roots: Topic[] = []
  for (const [r, row] of rows.entries()) {
    const fail = (msg: string): never => {
      throw Error('导图第 ' + (r + 1) + ' 行数据' + msg)
    }
    function text(key: string, limit = 2000) {
      const value = String(row[index.get(key) ?? -1] ?? '')
      if (value.length > limit) fail('的「' + key + '」过长')
      return value
    }
    function num(key: string, max = 1e15) {
      const raw = text(key).trim()
      if (!raw) return
      const v = Number(key.endsWith('(%)') ? raw.replace(/[%％]$/, '') : raw)
      if (!Number.isFinite(v) || v < 0 || v > max) fail('的「' + key + '」无效')
      return v
    }
    const id = text('节点序号').trim(),
      parent = text('父节点序号').trim()
    if (!id || nodes.has(id)) fail('缺少节点序号或序号重复')
    const n: Topic = { id: crypto.randomUUID(), t: text('节点名称', 10000), c: [] }
    nodes.set(id, { node: n, parent })
    const note = ['备注', '备注续2', '备注续3', '备注续4'].map((k) => text(k, 32767)).join('')
    if (note.length > 100000) fail('的备注超过 100000 字')
    if (note) n.note = note
    if (text('标签')) n.tag = text('标签')
    if (text('描述')) n.desc = text('描述')
    if (text('商品链接', 8192)) n.url = text('商品链接', 8192)
    const task = text('任务状态'),
      due = text('截止日期'),
      priority = text('优先级'),
      owner = text('负责人', 100)
    if (task && task !== '已完成' && task !== '未完成') fail('的任务状态无效')
    if (task) n.task = task === '已完成'
    if (due) {
      if (!validDate(due)) fail('的截止日期无效')
      n.due = due
    }
    if (priority) {
      const code = ['未指定', '高', '中', '低'].indexOf(priority)
      if (code < 0) fail('的优先级无效')
      n.priority = code
    }
    if (owner) n.owner = owner
    if (text('进度 (%)')) n.progress = num('进度 (%)', 100)
    const product: NonNullable<Topic['product']> = {}
    for (const k of Object.keys(productText) as (keyof typeof productText)[]) {
      const x = text(productText[k], k === 'imageUrl' ? 6000 : 2000)
      if (x) product[k] = x
    }
    const read = (map: Record<string, string>) => {
      const obj: Record<string, number> = {}
      for (const [key, label] of Object.entries(map)) {
        const v = num(label, key === 'fee' ? 100 : 1e15)
        if (v != null) obj[key] = v
      }
      return obj
    }
    Object.assign(product, read(productValues))
    if (Object.keys(product).length) n.product = product
    const ad = read(adValues)
    if (Object.keys(ad).length) n.ad = ad
    const m: NonNullable<Topic['metrics']> = read(metricValues)
    if (text('日期')) {
      if (!validDate(text('日期'))) fail('的日期无效')
      m.date = text('日期')
    }
    if (text('指标名称')) m.label = text('指标名称', 120)
    if (text('自定义公式')) m.formula = text('自定义公式', 512)
    if (text('显示百分比')) m.percent = text('显示百分比') === '是'
    if (text('历史记录', 32767)) {
      try {
        m.history = historyData(JSON.parse(text('历史记录', 32767)))
      } catch {
        fail('的历史记录无效')
      }
    }
    if (Object.keys(m).length) n.metrics = m
  }
  for (const { node, parent } of nodes.values()) {
    if (!parent) {
      roots.push(node)
      continue
    }
    const entry = nodes.get(parent)
    if (!entry) throw Error('导图表格缺少父节点，请检查父节点序号')
    entry.node.c.push(node)
  }
  let total = 0
  function count(n: Topic, depth = 1) {
    if (depth > 97) throw Error('导图层级超过上限')
    total++
    n.c.forEach((child) => count(child, depth + 1))
  }
  roots.forEach((n) => count(n))
  if (total !== nodes.size) throw Error('父节点序号形成循环，请检查表格')
  return roots
}

