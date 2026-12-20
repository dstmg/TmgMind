import React, { useEffect, useRef, useState } from 'react'
import { X, Check, FolderOpen, Trash2, Star, Type } from 'lucide-react'
import {
  authorFont,
  addFont,
  removeFont,
  localFonts,
  availableFonts,
  fontPrefs,
  saveFontPrefs,
  fontLabel,
  fontAvailable,
} from './fonts292'
import { nodeFontFamily } from './layout'
import type { Doc } from './data'
import { all } from './data'

export function FontPanel292({
  doc,
  close,
  changed,
  apply,
}: {
  doc: Doc
  close: () => void
  changed: () => void
  apply: (font: string, every: boolean, style: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null)
  const [prefs, updatePrefs] = useState(fontPrefs)
  const [font, pick] = useState(() =>
    [doc.root.font, prefs.font, authorFont].find((f) => f && fontAvailable(f))!,
  )
  const [every, setEvery] = useState(false)
  const [status, say] = useState(''),
    [busy, setBusy] = useState(false)
  const multi = !!doc.pages?.length
  const count =
    all(doc.root).length + (every ? (doc.pages || []).reduce((s, p) => s + all(p.root).length, 0) : 0)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  function remember(value: string, imported: boolean) {
    try {
      saveFontPrefs(value, imported)
      updatePrefs({ font: value, imported })
      say(
        imported
          ? '新建和导入时使用「' + fontLabel(value) + '」'
          : '新建使用「' + fontLabel(value) + '」，导入保留原字体',
      )
    } catch {
      say('无法保存偏好，请检查本机存储')
    }
  }
  async function install(f: File) {
    setBusy(true)
    say('正在本机载入字体…')
    try {
      const v = await addFont(f)
      changed()
      pick(v.id)
      say(v.saved ? '已添加到本机，可预览后应用' : '未能保存到本机，本次打开期间可用')
    } catch (e) {
      say(e instanceof Error ? e.message : '无法载入此文件')
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    setBusy(true)
    try {
      await removeFont(font)
      if (prefs.font === font) remember('', false)
      pick(authorFont)
      changed()
      say('已移除，使用该字体的节点将按本机可用字体显示')
    } catch {
      say('字体移除失败，请重试')
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      className="font292 yz-ui"
      ref={dialog}
      aria-labelledby="font292-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="font292-body">
        <div className="title292">
          <Type size={19} />
          <h2 id="font292-title">全图字体</h2>
          <button onClick={close} aria-label="关闭字体设置">
            <X size={18} />
          </button>
        </div>
        <div className="preview292" style={{ fontFamily: nodeFontFamily(font) }}>
          <strong>{doc.root.t.trim().slice(0, 42) || '中心主题'}</strong>
          <span>商品分析　·　推广投产比 3.50</span>
        </div>
        <div className="fontGrid292">
          {['', ...availableFonts()].map((f) => (
            <button
              type="button"
              key={f}
              disabled={busy}
              className={font === f ? 'pick292' : ''}
              aria-pressed={font === f}
              onClick={() => {
                pick(f)
                say('')
              }}
              title={fontLabel(f)}
              style={{ fontFamily: nodeFontFamily(f) }}
            >
              <span>{fontLabel(f)}</span>
              {font === f && <Check size={15} />}
            </button>
          ))}
        </div>
        <div className="row292">
          <input
            type="file"
            hidden
            accept=".ttf,.otf,.woff,.woff2"
            ref={file}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void install(f)
            }}
          />
          <button className="yz-btn" disabled={busy} onClick={() => file.current?.click()}>
            <FolderOpen size={15} />
            添加本机字体
          </button>
          {localFonts().includes(font) && (
            <button
              className="remove292"
              disabled={busy}
              onClick={() => void remove()}
              title="移除选中的本机字体"
            >
              <Trash2 size={15} />
              移除
            </button>
          )}
          <button className="favorite292" disabled={busy} onClick={() => remember(font, prefs.imported)}>
            <Star size={14} fill={prefs.font === font ? 'currentColor' : 'none'} />
            {prefs.font === font ? '新建默认字体' : '设为新建默认'}
          </button>
        </div>
        <div className="tip292">
          可选包解压后选思源黑体或霞鹜文楷，也可选自己的 TTF / OTF /
          WOFF。字体只保存在本机，导图不附带字体文件。
        </div>
        <label className="pref292">
          <input
            type="checkbox"
            checked={prefs.imported}
            disabled={busy}
            onChange={(e) => remember(prefs.font, e.target.checked)}
          />
          导入时也使用新建默认字体（{fontLabel(prefs.font)}）
        </label>
        {status && <p role="status">{status}</p>}
        <div className="style292">
          <div>
            <strong>作者推荐样式</strong>
            <small>微软雅黑 · 标题与正文按层级恢复字号和粗细</small>
          </div>
          <button disabled={busy} className="yz-btn" onClick={() => apply(authorFont, every, true)}>
            一键应用
          </button>
        </div>
        <div className="fontFoot292">
          <div>
            {multi ? (
              <div className="seg">
                {['当前画布', '全部画布'].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={every === !!i}
                    className={every === !!i ? 'on' : ''}
                    onClick={() => setEvery(!!i)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <b>当前画布</b>
            )}
            <small>{count} 个节点，包含折叠内容</small>
          </div>
          <button className="yz-btn yz-main" onClick={() => apply(font, every, false)} disabled={busy}>
            只换字体
          </button>
        </div>
      </div>
    </dialog>
  )
}
