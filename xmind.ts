import { knownFamily } from './fonts292.ts'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { clean, seed, uid, type Doc, type Page } from './data.ts'
import type { Topic } from './layout'

type Files = Record<string, Uint8Array>
const prefix = 'org.xmind.ui.'
const ids: Record<number, string> = {
  0: 'logic.right',
  1: 'map.unbalanced',
  3: 'logic.left',
  4: 'org-chart.down',
  5: 'org-chart.down',
  6: 'org-chart.up',
  9: 'timeline.horizontal',
  10: 'timeline.vertical',
  13: 'timeline.horizontal.up',
  16: 'fishbone.rightHeaded',
  17: 'fishbone.leftHeaded',
  18: 'tree.right',
  19: 'tree.left',
  26: 'matrix',
}
const old: Record<string, number> = {
  bracket: 2,
  'tree-table': 27,
  fan: 28,
  circle: 29,
  bubble: 30,
  'tree.cross': 31,
}
function structure(k: number) {
  return (
    prefix +
    (ids[k] ?? (k === 2 ? 'logic.right' : k >= 8 && k <= 15 ? 'timeline.horizontal' : 'map.unbalanced'))
  )
}
function layoutOf(v: string) {
  if (v === prefix + 'map') return 1
  return Number(
    Object.keys(ids).find((k) => structure(+k) === v) ?? old[v?.replace('org.tmgmind.ui.', '')] ?? 1,
  )
}
function list(e: Element | undefined, name: string) {
  return e ? Array.from(e.children).filter((c) => c.localName === name) : []
}
const one = (e: Element | undefined, name: string) => list(e, name)[0]
const val = (e: Element | undefined, key: string) =>
  Array.from(e?.attributes ?? []).find((a) => a.localName === key)?.value
function xml(bytes: Uint8Array) {
  const s = strFromU8(bytes)
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('不支持带外部声明的 XML')
  const x = new DOMParser().parseFromString(s, 'application/xml')
  if (x.getElementsByTagName('parsererror').length) throw Error('XML 内容损坏')
  return x.documentElement
}
function ext(v?: string) {
  try {
    return JSON.parse(v || '{}')
  } catch {
    return {}
  }
}
const shapeNames = [
  'roundedRect',
  'rect',
  'ellipse',
  'roundedRect',
  'diamond',
  'underline',
  'ellipse',
  'parallelogram',
  'hexagon',
  'hexagon',
  'octagon',
  'rightArrow',
]
const shapeId = (i: number) => prefix + 'topicShape.' + (shapeNames[i] || 'roundedRect')
function fromXML(files: Files) {
  const doc = xml(files['content.xml'])
  const styles = new Map<string, any>()
  if (files['styles.xml'])
    for (const s of xml(files['styles.xml']).getElementsByTagNameNS('*', 'style')) {
      const p = one(s, 'topic-properties')
      if (p)
        styles.set(val(s, 'id')!, Object.fromEntries(Array.from(p.attributes).map((a) => [a.name, a.value])))
    }
  function parse(t: Element, d = 0): any {
    if (!t || d > 96) throw Error('缺少中心主题或层级过深')
    const img = one(t, 'img'),
      pos = one(t, 'position'),
      notes = one(t, 'notes')
    const children: any = {}
    for (const group of list(one(t, 'children'), 'topics')) {
      const key = val(group, 'type') || 'attached'
      if (['attached', 'detached', 'summary'].includes(key))
        children[key] = list(group, 'topic').map((c) => parse(c, d + 1))
    }
    return {
      id: val(t, 'id'),
      title: one(t, 'title')?.textContent || '',
      structureClass: val(t, 'structure-class'),
      branch: val(t, 'branch'),
      fill: val(t, 'fill'),
      href: val(t, 'href'),
      style: { properties: styles.get(val(t, 'style-id') || val(t, 'style') || '') },
      notes: { plain: { content: one(notes, 'plain')?.textContent || one(notes, 'html')?.textContent } },
      image: img && {
        src: val(img, 'src'),
        width: Number.parseFloat(val(img, 'width') || ''),
        height: Number.parseFloat(val(img, 'height') || ''),
      },
      position: pos && { x: Number(val(pos, 'x')), y: Number(val(pos, 'y')) },
      markers: list(one(t, 'marker-refs'), 'marker-ref').map((el) => val(el, 'marker-id')),
      labels: list(one(t, 'labels'), 'label').map((el) => el.textContent),
      boundaries: list(one(t, 'boundaries'), 'boundary').map((el) => ({
        range: val(el, 'range'),
        title: one(el, 'title')?.textContent,
        tmg: ext(val(el, 'tmg')),
      })),
      summaries: list(one(t, 'summaries'), 'summary').map((el) => ({
        topicId: val(el, 'topic-id'),
        range: val(el, 'range'),
      })),
      tmg: ext(val(t, 'tmg')),
      children,
    }
  }
  return list(doc, 'sheet').map((s) => ({
    title: one(s, 'title')?.textContent,
    id: val(s, 'id'),
    rootTopic: parse(one(s, 'topic')),
    tmg: ext(val(s, 'tmg')),
    relationships: list(one(s, 'relationships'), 'relationship').map((r) => ({
      end1Id: val(r, 'end1'),
      end2Id: val(r, 'end2'),
      title: one(r, 'title')?.textContent,
      tmg: ext(val(r, 'tmg')),
    })),
  }))
}
export function encode(a: Uint8Array) {
  let s = ''
  for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384))
  return btoa(s)
}
export const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
export async function dimensions(src: string) {
  const im = new Image()
  im.src = src
  try {
    await im.decode()
    return im.naturalWidth / im.naturalHeight
  } catch {
    return 1
  }
}
export async function importMap(file: File): Promise<Doc> {
  if (file.size > 96 * 1024 * 1024) throw Error('文件超过 96 MB，请先拆分画布')
  if (!/\.xmind$/i.test(file.name)) return clean(JSON.parse(await file.text()))
  let total = 0,
    count = 0
  const seen = new Set()
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      if (
        // One image and one attachment per node, plus the four XML metadata entries.
        ++count > 6500 * 2 + 4 ||
        (total += e.originalSize) > 160 * 1024 * 1024 ||
        seen.has(e.name) ||
        e.name.includes('..') ||
        /^(\/|\\|__proto__|constructor)/.test(e.name)
      )
        throw Error('导图压缩包过大或目录不规范')
      seen.add(e.name)
      return (
        /^(content\.json$|content\.xml$|styles\.xml$|resources\/|attachments\/)/.test(e.name) ||
        (e.name === 'metadata.json' && e.originalSize <= 1024 * 1024)
      )
    },
  })
  const modern = !!files['content.json']
  if (!modern && !files['content.xml']) throw Error('缺少 XMind 内容，暂不支持加密文件')
  const sheets = modern ? JSON.parse(strFromU8(files['content.json']).replace(/^\ufeff/, '')) : fromXML(files)
  if (!Array.isArray(sheets) || !sheets.length) throw Error('文件没有画布')
  let bytes = 0,
    nodes = 0
  const jobs: Promise<void>[] = []
  function asset(src?: string) {
    if (!src?.startsWith('xap:')) return
    const path = src.slice(4).replace(/^\/+/, '')
    if (!/^(attachments|resources)\//.test(path)) return
    const data = files[path] || files[decodeURI(path)]
    if (data && (bytes += data.length) > 60 * 1024 * 1024) throw Error('嵌入资源过大，请拆分文件')
    return data
  }
  function read(t: any, d = 0): Topic {
    if (!t || ++nodes > 6500 || d > 96) throw Error('导图节点数或层级超过限制')
    const p = t.style?.properties || {},
      s = t.tmg || {}
    const n: Topic = {
      ...s,
      id: t.id || uid(),
      t: t.title ?? '',
      c: [],
      fold: t.branch === 'folded',
      fill: t.fill || p['svg:fill'] || s.fill,
      ink: p['fo:color'] || s.ink,
      note:
        t.notes?.plain?.content ??
        t.notes?.ops?.ops?.map((o: any) => (typeof o.insert === 'string' ? o.insert : '')).join(''),
      tag: t.labels?.join('、') || undefined,
      markers: t.markers
        ?.map((v: any) => v.markerId || v)
        .filter((a: any) => typeof a === 'string' && !a.startsWith('task-')),
    }
    if (!n.markers?.length) delete n.markers
    const task = t.markers?.find((v: any) => String(v.markerId || v).startsWith('task-'))
    if (task) n.task = (task.markerId || task) === 'task-done'
    if (d && t.structureClass && s.layout == null) n.layout = layoutOf(t.structureClass)
    const family = knownFamily(p['fo:font-family'])
    if (family) n.font = family
    if (p['fo:font-size']) n.size = parseInt(p['fo:font-size'])
    if (p['fo:font-weight']) n.bold = p['fo:font-weight'] === 'bold'
    if (p['fo:font-style']) n.italic = p['fo:font-style'] === 'italic'
    if (p['fo:text-decoration'] === 'underline') n.underline = true
    if (p['border-line-color']) n.border = p['border-line-color']
    if (p['border-line-width']) n.borderW = parseInt(p['border-line-width'])
    if (p['shape-class'] && s.shape == null)
      n.shape = shapeNames.findIndex((_, i) => shapeId(i) === p['shape-class'])
    const src = t.image?.src,
      data = asset(src)
    if (data) {
      const mime =
        data[0] === 137
          ? 'png'
          : data[0] === 255
            ? 'jpeg'
            : data[0] === 71
              ? 'gif'
              : data[0] === 82
                ? 'webp'
                : ''
      if (mime) {
        n.pic = 'data:image/' + mime + ';base64,' + encode(data)
        n.pw = Math.min(1200, Math.max(24, Math.round(t.image.width || 160)))
        if (t.image.width && t.image.height) n.ratio = t.image.width / t.image.height
        else
          jobs.push(
            dimensions(n.pic).then((r) => {
              n.ratio = r
            }),
          )
      }
    }
    const f = asset(t.href)
    if (f) n.attachment = { name: s.attachmentName || t.href.split('/').pop(), data: encode(f) }
    else if (t.href) n.url = t.href
    for (const type of ['attached', 'summary', 'detached']) {
      for (const x of t.children?.[type] || []) {
        const c = read(x, d + 1)
        if (type === 'summary') {
          c.summary = '概要'
          c.summaryRange = t.summaries?.find((v: any) => v.topicId === c.id)?.range
        }
        if (type === 'detached') c.float = x.position || { x: 300, y: n.c.length * 80 }
        n.c.push(c)
      }
    }
    if (Array.isArray(t.boundaries)) {
      const regular = n.c.filter((c) => !c.summary && !c.float)
      n.boundaries = []
      for (const b of t.boundaries.slice(0, regular.length * 2)) {
        const r = b.range?.match(/^\((\d+),\s*(\d+)\)$/)
        if (!r) continue
        const span = regular.slice(+r[1], +r[2] + 1).map((c) => c.id)
        // XMind ranges cover a contiguous interval. Reapply our exact membership only
        // while it still agrees with both ends of the interval in the imported file.
        const ids = b.tmg?.ids
        const wanted = Array.isArray(ids) && ids.length <= span.length ? new Set(ids) : null
        const exact =
          wanted && wanted.has(span[0]) && wanted.has(span.at(-1))
            ? span.filter((id) => wanted.has(id))
            : null
        n.boundaries.push({
          title: b.title || '',
          ids: exact && exact.length === wanted?.size ? exact : span,
        })
      }
    }
    return n
  }
  const pages: Page[] = sheets.map((s: any, index: number) => ({
    root: read(s.rootTopic),
    k: s.tmg?.k ?? layoutOf(s.rootTopic.structureClass),
    sid: s.id || uid(),
    title: s.title || '画布 ' + (index + 1),
    index,
    links: (s.relationships || []).map((r: any) => [r.end1Id, r.end2Id, { ...r.tmg, title: r.title }]),
  }))
  await Promise.all(jobs)
  const activeId =
    modern && files['metadata.json'] ? ext(strFromU8(files['metadata.json']))?.activeSheetId : undefined
  const active =
    (modern ? pages.find((p) => p.sid === activeId) : pages.find((_, i) => sheets[i].tmg?.active === true)) ??
    pages[0]
  const { theme, dx, dy, dots, line, shape, rainbow, align } = sheets[0].tmg || {}
  return clean({
    ...seed(),
    theme,
    dx,
    dy,
    dots,
    line,
    shape,
    rainbow,
    align,
    ...active,
    pages: pages.filter((page) => page !== active),
    format: modern ? 'json' : 'xml',
  })
}
export function current(d: Doc): Page {
  return { root: d.root, k: d.k, sid: d.sid, title: d.title, index: d.index ?? 0, links: d.links }
}
export function sheetsOf(d: Doc) {
  return [current(d), ...(d.pages ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
}
function escape(v: any) {
  return String(v ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\r', '&#13;')
}
function legacy(data: any[], files: Files) {
  const e = escape
  const styles: string[] = []
  function topic(n: any): string {
    let src = '<title>' + e(n.title) + '</title>'
    if (n.position) src += '<position svg:x="' + n.position.x + '" svg:y="' + n.position.y + '"/>'
    if (n.image)
      src +=
        '<xhtml:img xhtml:src="' +
        e(n.image.src) +
        '" svg:width="' +
        n.image.width +
        '" svg:height="' +
        n.image.height +
        '"/>'
    if (n.labels)
      src += '<labels>' + n.labels.map((v: string) => '<label>' + e(v) + '</label>').join('') + '</labels>'
    if (n.markers)
      src +=
        '<marker-refs>' +
        n.markers.map((v: any) => '<marker-ref marker-id="' + e(v.markerId) + '"/>').join('') +
        '</marker-refs>'
    if (n.notes) src += '<notes><plain>' + e(n.notes.plain.content) + '</plain></notes>'
    if (n.children)
      src +=
        '<children>' +
        Object.entries(n.children)
          .map(([type, c]) => '<topics type="' + type + '">' + (c as any[]).map(topic).join('') + '</topics>')
          .join('') +
        '</children>'
    if (n.boundaries)
      src +=
        '<boundaries>' +
        n.boundaries
          .map(
            (b: any) =>
              '<boundary id="' +
              b.id +
              (b.tmg ? '" tmg="' + e(JSON.stringify(b.tmg)) : '') +
              '" range="' +
              e(b.range) +
              '"><title>' +
              e(b.title) +
              '</title></boundary>',
          )
          .join('') +
        '</boundaries>'
    if (n.summaries)
      src +=
        '<summaries>' +
        n.summaries
          .map(
            (s: any) =>
              '<summary id="' + s.id + '" topic-id="' + e(s.topicId) + '" range="' + e(s.range) + '"/>',
          )
          .join('') +
        '</summaries>'
    const style = uid()
    styles.push(
      '<style id="' +
        style +
        '" type="topic"><topic-properties ' +
        Object.entries(n.style.properties)
          .filter(([, v]) => v != null)
          .map(([k, v]) => k + '="' + e(v) + '"')
          .join(' ') +
        '/></style>',
    )
    return (
      '<topic id="' +
      e(n.id) +
      '" style-id="' +
      style +
      '" tmg="' +
      e(JSON.stringify(n.tmg)) +
      '"' +
      (n.href ? ' xlink:href="' + e(n.href) + '"' : '') +
      (n.structureClass ? ' structure-class="' + e(n.structureClass) + '"' : '') +
      (n.branch ? ' branch="folded"' : '') +
      '>' +
      src +
      '</topic>'
    )
  }
  const ns =
    ' xmlns:svg="http://www.w3.org/2000/svg" xmlns:fo="http://www.w3.org/1999/XSL/Format" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink"'
  const head = '<?xml version="1.0" encoding="UTF-8"?>'
  files['content.xml'] = strToU8(
    head +
      '<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" version="2.0"' +
      ns +
      '>' +
      data
        .map(
          (s) =>
            '<sheet id="' +
            e(s.id) +
            '" tmg="' +
            e(JSON.stringify(s.tmg)) +
            '"><title>' +
            e(s.title) +
            '</title>' +
            topic(s.rootTopic) +
            '<relationships>' +
            s.relationships
              .map(
                (r: any) =>
                  '<relationship id="' +
                  r.id +
                  '" end1="' +
                  e(r.end1Id) +
                  '" end2="' +
                  e(r.end2Id) +
                  '" tmg="' +
                  e(JSON.stringify(r.tmg)) +
                  '"><title>' +
                  e(r.title) +
                  '</title></relationship>',
              )
              .join('') +
            '</relationships></sheet>',
        )
        .join('') +
      '</xmap-content>',
  )
  files['styles.xml'] = strToU8(
    head +
      '<xmap-styles xmlns="urn:xmind:xmap:xmlns:style:2.0" version="2.0"' +
      ns +
      '><styles>' +
      styles.join('') +
      '</styles></xmap-styles>',
  )
  files['meta.xml'] = strToU8(
    head + '<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0"><Creator>TmgMind</Creator></meta>',
  )
  files['META-INF/manifest.xml'] = strToU8(
    head +
      '<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">' +
      Object.keys(files)
        .map(
          (k) =>
            '<file-entry full-path="' +
            e(k) +
            '" media-type="' +
            (k.endsWith('.xml') ? 'text/xml' : '') +
            '"/>',
        )
        .join('') +
      '</manifest>',
  )
}
export function exportMap(d: Doc, xml = false) {
  const files: Files = {}
  function build(n: Topic, depth: number, k?: number): any {
    const { id, t, c, pic, attachment, float, markers, note, tag, url, fold, boundaries, ...custom } = n
    const props = {
      'svg:fill': n.fill,
      'fo:color': n.ink,
      'fo:font-family': n.font?.startsWith('TMGFont') ? undefined : n.font,
      'fo:font-size': n.size ? n.size + 'pt' : undefined,
      'fo:font-weight': n.bold == null ? undefined : n.bold ? 'bold' : 'normal',
      'fo:font-style': n.italic ? 'italic' : undefined,
      'fo:text-decoration': n.underline ? 'underline' : undefined,
      'border-line-color': n.border,
      'border-line-width': n.borderW == null ? undefined : n.borderW + 'pt',
      'shape-class': n.shape != null ? shapeId(n.shape) : undefined,
    }
    const out: any = {
      id,
      class: 'topic',
      title: t,
      style: { id: uid(), properties: props },
      tmg: { ...custom, attachmentName: attachment?.name, url: attachment ? url : undefined },
      branch: fold ? 'folded' : undefined,
      position: float,
      href: url,
      structureClass: k != null ? structure(k) : n.layout != null ? structure(n.layout) : undefined,
    }
    if (note) out.notes = { plain: { content: note } }
    if (tag) out.labels = tag.split('、')
    const ids = [...(markers || []), ...(n.task == null ? [] : [n.task ? 'task-done' : 'task-start'])]
    if (ids.length) out.markers = ids.map((markerId) => ({ markerId }))
    if (pic) {
      const path = (xml ? 'attachments/' : 'resources/') + uid() + '.' + pic.split(';')[0].split('/')[1]
      files[path] = decode(pic.split(',')[1])
      out.image = { src: 'xap:' + path, width: n.pw || 150, height: (n.pw || 150) / (n.ratio || 1) }
    }
    if (attachment) {
      const path =
        'attachments/' +
        uid() +
        '-' +
        attachment.name.replace(/[^\w.\-\u4e00-\u9fff]/g, '_').replace(/\.{2,}/g, '_')
      files[path] = decode(attachment.data)
      out.href = 'xap:' + path
    }
    if (c.length) {
      out.children = {}
      const regular = c.filter((t) => !t.summary && !t.float)
      const count = regular.length
      if (boundaries?.length) {
        for (const b of boundaries) {
          const members = new Set(b.ids)
          const indices = regular.map((c, i) => (members.has(c.id) ? i : -1)).filter((i) => i >= 0)
          if (indices.length)
            (out.boundaries ??= []).push({
              id: uid(),
              class: 'boundary',
              title: b.title,
              range: '(' + indices[0] + ',' + indices.at(-1) + ')',
              tmg:
                indices.at(-1)! - indices[0] + 1 === indices.length
                  ? undefined
                  : { ids: indices.map((i) => regular[i].id) },
            })
        }
      }
      for (const child of c) {
        const type = child.float ? 'detached' : child.summary && count ? 'summary' : 'attached'
        ;(out.children[type] ??= []).push(build(child, depth + 1))
        if (type === 'summary') {
          const r = child.summaryRange?.match(/^\((\d+),\s*(\d+)\)$/)
          ;(out.summaries ??= []).push({
            id: uid(),
            topicId: child.id,
            range:
              r && +r[1] <= +r[2] && +r[2] < count
                ? '(' + r[1] + ',' + r[2] + ')'
                : '(0,' + (count - 1) + ')',
          })
        }
      }
    }
    return out
  }
  const { theme, dx, dy, rainbow, line, shape, align, dots } = d
  const ordered = sheetsOf(d)
  const active = ordered.findIndex((p) => p.root === d.root)
  const sheetIds = new Set<string>()
  function sheetId(sid?: string) {
    const id = sid && !sheetIds.has(sid) ? sid : uid()
    sheetIds.add(id)
    return id
  }
  const sheets = ordered.map((p, i) => ({
    id: sheetId(p.sid),
    class: 'sheet',
    title: p.title || p.root.t,
    tmg: {
      theme,
      dx,
      dy,
      rainbow,
      line,
      shape,
      align,
      dots,
      k: p.k,
      active: xml && active === i ? true : undefined,
    },
    rootTopic: build(p.root, 0, p.k),
    relationships: p.links.map(([end1Id, end2Id, r]) => ({
      id: uid(),
      class: 'relationship',
      end1Id,
      end2Id,
      title: r?.title || '',
      tmg: r,
    })),
  }))
  if (xml) legacy(sheets, files)
  else {
    files['content.json'] = strToU8(JSON.stringify(sheets))
    files['metadata.json'] = strToU8(
      JSON.stringify({
        creator: { name: 'TmgMind', version: '2.9.1' },
        activeSheetId: sheets[active].id,
        dataStructureVersion: '2',
      }),
    )
    files['manifest.json'] = strToU8(
      JSON.stringify({ 'file-entries': Object.fromEntries(Object.keys(files).map((k) => [k, {}])) }),
    )
  }
  return new Blob([new Uint8Array(zipSync(files, { level: 3 }))], { type: 'application/vnd.xmind.workbook' })
}
