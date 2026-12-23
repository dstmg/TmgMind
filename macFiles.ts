// Private to the packaged WKWebView. Other builds keep normal browser downloads.
type SavePort = { postMessage: (body: Record<string, string | number>) => Promise<string> }
const host = globalThis as typeof globalThis & {
  __TMG_MAC__?: boolean
  webkit?: { messageHandlers?: { tmgSave?: SavePort } }
}
export const macApp = host.__TMG_MAC__ === true
let writing = false

export function downloadName(title: string, suffix: string) {
  const safe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
  const stem = safe(title).trim().replace(/^\.+/, '') || '导图'
  const tail = Array.from(safe(suffix)).slice(-42)
  const utf = new TextEncoder()
  const parts = Array.from(stem).slice(0, 75)
  while (utf.encode(parts.join('') + tail.join('')).length > 235) parts.pop()
  return parts.join('') + tail.join('')
}

// Request a save destination first. Wait for each chunk to be acknowledged so the
// WebContent process never holds a full second base64 copy of a large document.
export async function saveMacFile(blob: Blob, name: string, say: (s: string) => void) {
  const port = host.webkit?.messageHandlers?.tmgSave
  if (!port) return say('未连接 Mac 保存窗口，请保留导图并重新打开应用')
  if (writing) return say('上一份文件还在保存中')
  if (blob.size > 128 * 1024 * 1024) return say('文件超过 128 MB，请拆分后保存')
  writing = true
  let opened = false
  try {
    const send = async (body: Parameters<SavePort['postMessage']>[0]) => {
      const status = await port.postMessage(body)
      if (status !== 'ok' && !(body.op === 'begin' && status === 'cancel')) throw Error()
      return status
    }
    if ((await send({ op: 'begin', name, size: blob.size })) === 'cancel') return
    opened = true
    const size = 384 * 1024
    for (let at = 0; at < blob.size; at += size) {
      const chunk = new Uint8Array(await blob.slice(at, at + size).arrayBuffer())
      let str = ''
      for (let i = 0; i < chunk.length; i += 8192) {
        str += String.fromCharCode(...chunk.subarray(i, i + 8192))
      }
      await send({ op: 'chunk', data: btoa(str) })
    }
    await send({ op: 'finish' })
    say('已保存文件')
  } catch {
    if (opened) await port.postMessage({ op: 'cancel' }).catch(() => {})
    say('未能写入文件，请检查磁盘空间或换一个保存位置')
  } finally {
    writing = false
  }
}
