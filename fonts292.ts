import type { Topic } from './layout'
import type { Doc } from './data'
import { cleanRuns } from './rich.ts'

export const systemFonts = ['微软雅黑', '宋体', '黑体', '楷体', 'Arial']
export const extraFonts = ['Source Han Sans CN', 'LXGW WenKai']
const names: Record<string, string> = { 'Source Han Sans CN': '思源黑体 CN', 'LXGW WenKai': '霞鹜文楷' }
export function validFont(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (systemFonts.includes(value) || extraFonts.includes(value) || /^TMGFont[a-f0-9]{24}$/.test(value))
  )
}
export function knownFamily(value: unknown) {
  if (typeof value !== 'string') return
  const family = value
    .split(',')[0]
    .trim()
    .replace(/^['"]|['"]$/g, '')
  const alias: Record<string, string> = {
    'Microsoft YaHei': '微软雅黑',
    'Microsoft YaHei UI': '微软雅黑',
    SimSun: '宋体',
    SimHei: '黑体',
    KaiTi: '楷体',
    '思源黑体 CN': extraFonts[0],
    霞鹜文楷: extraFonts[1],
  }
  return validFont(family) ? family : Object.hasOwn(alias, family) ? alias[family] : undefined
}
export const authorFont = '微软雅黑'
export function fontTree(root: Topic, font: string, recommended = false): Topic {
  const out = { ...root, c: root.c.map((n) => fontTree(n, font, recommended)) }
  if (font) out.font = font
  else delete out.font
  if (recommended) {
    delete out.size
    delete out.bold
    if (out.runs)
      out.runs = cleanRuns(
        out.runs.map(({ size, ...run }) => run),
        out.t,
      )
  }
  return out
}
export function applyFont(doc: Doc, font: string, every: boolean, recommended = false): Doc {
  const next = { ...doc, root: fontTree(doc.root, font, recommended) }
  if (every && doc.pages)
    next.pages = doc.pages.map((p) => ({ ...p, root: fontTree(p.root, font, recommended) }))
  return next
}
const key = 'tmgmind-fonts-292'
export function fontPrefs(): { font: string; imported: boolean } {
  try {
    const { font, imported } = JSON.parse(localStorage.getItem(key) || '{}')
    if (font === '' || validFont(font)) return { font, imported: imported === true }
  } catch {}
  return { font: '', imported: false }
}
export function saveFontPrefs(font: string, imported: boolean) {
  localStorage.setItem(key, JSON.stringify({ font, imported }))
}

type FaceData = { id: string; name: string; file: File }
const library = new Map<string, FaceData & { face: FontFace }>()
const installed = new Set<string>()
export const availableFonts = () => [...systemFonts, ...new Set([...installed, ...library.keys()])]
export function fontLabel(font: string) {
  if (!font) return '默认字体'
  if (systemFonts.includes(font)) return font
  return names[font] || library.get(font)?.name || '未载入的本地字体'
}
export function fontAvailable(font: string) {
  return !font || systemFonts.includes(font) || installed.has(font) || library.has(font)
}
export const localFonts = () => Array.from(library.keys())
async function savedFonts(method: 'add' | 'remove' | 'read', id = '', record?: FaceData) {
  const db = await new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open('TmgMindLocalFonts', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('fonts')
    r.onsuccess = () => ok(r.result)
    r.onerror = r.onblocked = () => fail(new Error('字体缓存不可用'))
  })
  try {
    return await new Promise<FaceData[]>((ok, fail) => {
      const tx = db.transaction('fonts', method === 'read' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('fonts')
      const read = method === 'read' ? store.getAll() : null
      if (method === 'remove') store.delete(id)
      if (method === 'add') store.put(record, id)
      tx.oncomplete = () => ok(read?.result || [])
      tx.onabort = () => fail(tx.error)
    })
  } finally {
    db.close()
  }
}
async function activate(item: FaceData, bytes?: ArrayBuffer) {
  if (!validFont(item.id) || systemFonts.includes(item.id)) throw Error('无法识别字体')
  const face = await new FontFace(item.id, bytes || (await item.file.arrayBuffer())).load()
  const prev = library.get(item.id)
  if (prev) document.fonts.delete(prev.face)
  document.fonts.add(face)
  library.set(item.id, { ...item, face })
}
export async function restoreFonts() {
  if (typeof document === 'undefined' || !document.fonts) return
  const system = extraFonts.map(async (id) => {
    const probe = await new FontFace('TMGProbe', 'local("' + id + '")').load()
    if (probe.status === 'loaded') installed.add(id)
  })
  await Promise.allSettled([
    ...system,
    savedFonts('read').then((items) => Promise.allSettled(items.map((item) => activate(item)))),
  ])
}
export async function addFont(file: File) {
  if (!/\.(otf|ttf|woff2?)$/i.test(file.name) || !file.size || file.size > 48 * 1024 * 1024)
    throw Error('请选择解压后的 TTF、OTF 或 WOFF 字体，单个不超过 48 MB')
  const bytes = await file.arrayBuffer()
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const id =
    hash === 'e2bc8a2e7f37474b774fff8db758681ece40bb6947a90d571bce9dd60671a8e4'
      ? extraFonts[0]
      : hash === '2d73eea94ad808999d90c0000c239a84a33b09d4bc6ab6c5b8bbf1eda8a7fc8b'
        ? extraFonts[1]
        : 'TMGFont' + hash.slice(0, 24)
  if (!library.has(id) && library.size >= 5) throw Error('已载入 5 个字体，请先移除暂时不用的字体')
  const record = { id, file, name: file.name.replace(/\.[^.]+$/, '').slice(0, 65) }
  try {
    await activate(record, bytes)
  } catch {
    throw Error('字体文件无法读取，请换一个有效的字体文件')
  }
  const saved = await savedFonts('add', id, record).then(
    () => true,
    () => false,
  )
  return { id, saved }
}
export async function removeFont(id: string) {
  const item = library.get(id)
  if (!item) return
  await savedFonts('remove', id)
  document.fonts.delete(item.face)
  library.delete(id)
}
// Font bytes are only used for the transient rasterization, never added to
// exported maps or SVG documents.
export async function inlineRasterFonts(svg: SVGSVGElement, used: Set<string>) {
  const rules = await Promise.all(
    [...library.values()]
      .filter((x) => used.has(x.id))
      .map(async (x) => {
        const url = await new Promise<string>((ok, fail) => {
          const reader = new FileReader()
          reader.onload = () => ok(String(reader.result))
          reader.onerror = () => fail(reader.error)
          reader.readAsDataURL(new Blob([x.file], { type: 'application/octet-stream' }))
        })
        return '@font-face{font-family:"' + x.id + '";src:url("' + url + '")}'
      }),
  )
  if (rules.length) {
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style')
    style.textContent = rules.join('\n')
    svg.prepend(style)
  }
}
