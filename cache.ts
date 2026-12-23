export const storageKey = 'tmgmind-2.9'
let db: IDBDatabase | undefined
export async function connect() {
  try {
    db = await new Promise<IDBDatabase>((ok, fail) => {
      const req = indexedDB.open('TmgMind29', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('docs')
      req.onsuccess = () => ok(req.result)
      req.onblocked = () => fail(new Error('导图缓存正在被占用'))
      req.onerror = () => fail(req.error)
    })
  } catch {}
}
// A small synchronous save can overtake a pending IndexedDB write. Only a
// successful newer save may supersede the previous recoverable version.
const committed = new Map<string, number>()
let sequence = 0
export async function persist(k: string, v: unknown) {
  const version = ++sequence
  const data = JSON.stringify(v)
  try {
    if (data.length < 1600000) {
      localStorage.setItem(k, data)
      committed.set(k, version)
      return
    }
  } catch {}
  if (!db) throw Error('存储空间不足')
  const tx = db.transaction('docs', 'readwrite')
  tx.objectStore('docs').put(v, k)
  await new Promise<void>((ok, fail) => {
    tx.oncomplete = () => ok()
    tx.onabort = () => fail(tx.error)
  })
  if ((committed.get(k) ?? 0) < version) {
    localStorage.setItem(k, 'indexed')
    committed.set(k, version)
  }
}
export async function readCache(k: string) {
  const s = localStorage.getItem(k)
  if (s === 'indexed') {
    if (!db) throw Error('无法读取本机大文件缓存')
    const req = db.transaction('docs').objectStore('docs').get(k)
    return await new Promise<any>((ok, fail) => {
      // An IndexedDB marker without a record is a failed restore. Returning
      // undefined here would treat it as first launch and autosave the demo.
      req.onsuccess = () => {
        if (req.result == null) fail(Error('未找到本机大文件缓存'))
        else ok(req.result)
      }
      req.onerror = () => fail(req.error)
    })
  }
  return s ? JSON.parse(s) : undefined
}
