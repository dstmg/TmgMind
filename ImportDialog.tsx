import { useControls } from './controls'
import React, { useRef, useState, useMemo, useEffect } from 'react'
import { X, FileUp, Table2, FileText, Plug, ChevronRight, ArrowRight, Check } from 'lucide-react'
import {
  readSource,
  rowsToTopics,
  mapping,
  markdownTopics,
  withHeader,
  blankStats,
  isTotal,
} from './import25'
import { restoreOutline } from './excel28'
import { adTotals, money, ratio } from './commerce'
import { all } from './data'
import type { Topic } from './layout'
export type Mode = 'table' | 'markdown' | 'plugin'
export type ImportRequest = { mode: Mode; input?: File | string; image?: File }
type Parsed = Awaited<ReturnType<typeof readSource>>
const labels: Record<string, string> = {
  skip: '忽略',
  date: '日期分层',
  raw: '原文与列名存备注',
  impressions: '展现量',
  clicks: '点击量',
  visitors: '访客数',
  orders: '成交笔数',
  paid: '支付金额（非广告）',
  level: '层级',
  title: '节点名称',
  shop: '店铺',
  platform: '平台',
  sku: '商品 ID / SKU',
  price: '到手价',
  cost: '单件成本',
  sales: '销量',
  point: '卖点',
  pack: '包装费',
  shipping: '运费',
  promo: '单件推广费',
  fee: '平台费率 (%)',
  target: '目标投产比',
  imageUrl: '主图链接',
  url: '商品链接',
  spend: '推广花费',
  revenue: '归因成交额',
  keyword: '关键词',
  note: '备注',
  tag: '标签',
}
const modes = [
  ['table', 'Excel / 表格', Table2],
  ['markdown', 'Markdown / AI', FileText],
  ['plugin', '插件数据', Plug],
] as const
const examples: Record<Mode, string> = {
  table: '渠道\t商品名称\t花费\t成交金额\n搜索推广\t通勤杯\t300\t1200\n推荐推广\t通勤杯\t100\t200',
  markdown:
    '# 通勤杯上新\n## 买家最在意什么\n- 放在包里是否会漏水\n- 杯架能否放下\n## 本周素材任务\n- [ ] 拍摄横放实测\n- [x] 标注杯底直径',
  plugin:
    '店铺名称\t商品ID\t商品标题\t到手价\t商品链接\n甲店\t00123\t通勤杯 500mL\t79\thttps://example.invalid/00123\n乙店\t00876\t随行杯 500mL\t89\thttps://example.invalid/00876',
}
// Retain only column-role names and a signature of the ordered header. No row or file contents.
function cacheKey(data: Parsed) {
  const text = JSON.stringify(data.headers)
  let a = 1,
    b = 7
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619)
    b = (Math.imul(b, 31) + text.charCodeAt(i)) | 0
  }
  return 'mind28-fields-' + a + '-' + b
}
function isOutline(data?: Parsed) {
  return !!data && ['节点序号', '父节点序号', '节点名称'].every((k) => data.headers.includes(k))
}
export function ImportDialog({
  request,
  destination,
  close,
  apply,
  asImage,
  onRefresh,
}: {
  request: ImportRequest
  destination: string
  close: () => void
  apply: (t: Topic[], sheet: boolean, name: string) => void
  asImage: (f: File) => void
  onRefresh?: (items: Topic[], name: string) => void
}) {
  const [mode, setMode] = useState<Mode>(request.mode),
    [draft, setDraft] = useState(typeof request.input === 'string' ? request.input : ''),
    [roles, map] = useState<string[]>([]),
    [data, setData] = useState<Parsed>(),
    [message, err] = useState(''),
    [busy, setBusy] = useState(false),
    [skipHeader, skip] = useState(true),
    [sheet, setSheet] = useState(false),
    [md, show] = useState<Topic[]>([]),
    [name, title] = useState('')
  const [sheets, setSheets] = useState<string[]>([]),
    [activeSheet, setActiveSheet] = useState(0),
    [totals, includeTotals] = useState(false),
    [merge, setMerge] = useState(false),
    [outline, setOutline] = useState(false),
    [remember, setRemember] = useState(true),
    [recalled, setRecalled] = useState(false),
    [hint, setHint] = useState(''),
    [sourceName, fileName] = useState('')
  const selectedFile = useRef<File | null>(null)
  const mount = useControls<HTMLDivElement>(mode)
  const seq = useRef(0),
    pick = useRef<HTMLInputElement>(null)
  function reset(keepWorkbook = false) {
    seq.current++
    includeTotals(false)
    setMerge(false)
    setRecalled(false)
    setOutline(false)
    setHint('')
    if (!keepWorkbook) {
      selectedFile.current = null
      setSheets([])
      setActiveSheet(0)
      fileName('')
    }
    setData(undefined)
    show([])
    err('')
    setBusy(false)
    title('')
    skip(true)
  }
  function changeMode(m: Mode) {
    if (m === mode) return
    reset()
    setMode(m)
    setDraft('')
  }
  function setup(source: Parsed, auto = true) {
    const check = mapping(source.headers)
    const hasHeader = source.headerAt !== -1
    const outlineMode = isOutline(source)
    let roles = check.roles
    let recall = false
    if (auto && remember && hasHeader && !outlineMode) {
      try {
        const saved = JSON.parse(localStorage.getItem(cacheKey(source)) || 'null')
        if (
          Array.isArray(saved) &&
          saved.length === roles.length &&
          saved.every((v) => typeof v === 'string' && Object.hasOwn(labels, v))
        ) {
          roles = saved
          recall = true
        }
      } catch {}
    }
    setData(source)
    map(roles)
    skip(hasHeader)
    setRecalled(recall)
    setMerge(false)
    includeTotals(false)
    setOutline(outlineMode)
    setHint(recall ? '已沿用上次字段对应' : hasHeader ? check.warnings.join('。') : '请逐列指定用途')
  }
  async function parse(input: File | string, example = false, index = 0, change = false) {
    reset(change)
    setActiveSheet(index)
    if (typeof input !== 'string') {
      selectedFile.current = input
      fileName(input.name)
    }
    const id = seq.current
    setBusy(true)
    try {
      if (typeof input !== 'string' && input.size > 32 * 1024 * 1024) throw Error('导入文件请控制在 32 MB 内')
      const direct = typeof input === 'string' && mode === 'markdown'
      const markdownFile = input instanceof File && /\.(markdown|md|txt)$/i.test(input.name)
      const parsed =
        direct || markdownFile
          ? undefined
          : await readSource(input, index, (names) => {
              if (id === seq.current) setSheets(names)
            })
      if (id !== seq.current) return
      if (!parsed || parsed.kind === 'markdown') {
        const source = typeof input === 'string' ? input : await input.text()
        if (id !== seq.current) return
        if (!source.trim()) throw Error('没有可插入的文字')
        const topics = markdownTopics(source)
        show(topics)
        setMode('markdown')
        setDraft(source)
        title(topics.length === 1 ? topics[0].t : '文本大纲')
      } else {
        if (!parsed.headers.length) throw Error('没有识别到表格列')
        setup(parsed, !example)
        title(
          example
            ? '模拟数据'
            : typeof input === 'string'
              ? '表格导入'
              : input.name.replace(/\.[^.]+$/, '').slice(0, 36) +
                (parsed.sheetNames && parsed.sheetNames.length > 1 ? ' · ' + parsed.sheetNames[index] : ''),
        )
      }
    } catch (e) {
      if (id === seq.current) err(e instanceof Error && e.message ? e.message : '无法识别文件，请检查格式')
    } finally {
      if (id === seq.current) setBusy(false)
    }
  }
  useEffect(() => {
    if (request.input) void parse(request.input)
    return () => {
      seq.current++
    }
  }, [])
  const totalRows = useMemo(
    () => (data && !outline ? data.rows.filter((r) => isTotal(r, roles)).length : 0),
    [data, roles, outline],
  )
  const parsed = useMemo(() => {
    const stats = blankStats()
    try {
      if (data && !data.rows.length) throw Error('当前表头下没有明细，请检查表头行或更换工作表')
      if (data && !outline && roles.every((s) => s === 'skip')) throw Error('请选择至少一列生成节点')
      const topics = data
        ? outline
          ? restoreOutline(data.rows, data.headers)
          : rowsToTopics(data.rows, roles, { headers: data.headers, stats, merge, totals })
        : md
      if (outline && data) stats.used = data.rows.length
      const count = topics.reduce((sum, t) => sum + all(t).length, 0)
      if (data && !count)
        throw Error(
          totalRows === data.rows.length && !totals
            ? '已排除全部合计行，没有明细'
            : '没有生成节点，请检查列用途',
        )
      if (count > 6500) throw Error('超过 6500 个节点，请分批导入')
      const ad = data ? adTotals({ t: '', id: 'check', c: topics }).get('check') : undefined
      return { topics, count, problem: '', stats, ad }
    } catch (e) {
      return {
        topics: [],
        count: 0,
        problem: e instanceof Error ? e.message : '导入数据格式有误',
        stats,
        ad: undefined,
      }
    }
  }, [md, data, roles, merge, totals, outline, totalRows])
  function commit(refresh = false) {
    if (!parsed.count || busy) return
    if (data && skipHeader && !outline) {
      try {
        if (remember) localStorage.setItem(cacheKey(data), JSON.stringify(roles))
        else localStorage.removeItem(cacheKey(data))
      } catch {}
    }
    if (refresh && onRefresh) onRefresh(parsed.topics, name || '表格数据')
    else apply(parsed.topics, sheet, name || '导入内容')
  }
  const { stats, ad } = parsed
  function preview(n: Topic, level: number): React.ReactNode {
    return (
      <div key={n.id} className="imp-path">
        <div>
          <i />
          {n.task != null ? (n.task ? '☑ ' : '☐ ') : ''}
          {n.t}
          <small>
            {n.product?.price != null
              ? '¥' + n.product.price
              : n.ad?.spend != null
                ? '花费 ' + n.ad.spend
                : n.tag || ''}
          </small>
        </div>
        {level < 3 && n.c.slice(0, 5).map((c) => preview(c, level + 1))}
      </div>
    )
  }
  return (
    <div
      className="veil imp"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div ref={mount} className="imp-box" role="dialog" aria-label="导入内容" aria-modal="true">
        <div className="imp-top">
          <b>导入内容</b>
          <button title="关闭导入" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <div className="imp-tabs">
          {modes.map(([m, t, I]) => (
            <button key={m} className={mode === m ? 'chosen' : ''} onClick={() => changeMode(m)}>
              <I size={17} />
              {t}
            </button>
          ))}
        </div>
        <div className={'imp-body' + (data ? ' imp-loaded' : '')}>
          <div className="imp-source">
            <p>
              {mode === 'table'
                ? '从 Excel 复制多列或打开 .xlsx、CSV、TSV 文件。可切换工作表与表头行。'
                : mode === 'plugin'
                  ? '打开淘宝监控、搜索洞察导出的本地备份或表格。仅在本机处理，主图地址不自动联网。'
                  : '粘贴 AI 回复、标题和列表，或打开 Markdown / TXT 文件。支持复选任务和链接。'}
            </p>
            <input
              ref={pick}
              type="file"
              hidden
              accept={
                mode === 'table'
                  ? '.xlsx,.csv,.tsv'
                  : mode === 'plugin'
                    ? '.json,.xlsx,.csv,.tsv'
                    : '.md,.markdown,.txt'
              }
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) {
                  setDraft('')
                  void parse(f)
                }
                e.target.value = ''
              }}
            />
            <button
              className="imp-file"
              onClick={() => pick.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                const f = e.dataTransfer.files[0]
                if (f) {
                  setDraft('')
                  void parse(f)
                }
              }}
            >
              <FileUp size={19} />
              <span title={sourceName}>{sourceName || '选择或拖放文件'}</span>
            </button>
            {sheets.length > 0 && (
              <label className="imp-picker">
                工作表
                <select
                  aria-label="工作表"
                  value={activeSheet}
                  disabled={busy}
                  onChange={(e) => {
                    if (selectedFile.current) void parse(selectedFile.current, false, +e.target.value, true)
                  }}
                >
                  {sheets.map((name, i) => (
                    <option key={i} value={i}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {data && data.lines && (
              <label className="imp-picker">
                表头行
                <select
                  aria-label="表头行"
                  value={data.headerAt ?? 0}
                  onChange={(e) => setup(withHeader(data, +e.target.value))}
                >
                  <option value={-1}>无表头，保留全部行</option>
                  {data.lines.slice(0, 100).map((row, i) => (
                    <option key={i} value={i}>
                      第 {data.rowNumbers?.[i] ?? i + 1} 行 ·{' '}
                      {row
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((s) => s.slice(0, 15))
                        .join(' / ')}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {data && isOutline(data) && (
              <label className="imp-check">
                <input type="checkbox" checked={outline} onChange={(e) => setOutline(e.target.checked)} />
                按节点序号还原导图层级
              </label>
            )}
            {data && !outline && (
              <>
                {totalRows > 0 && (
                  <label className={'imp-check' + (totals ? ' imp-warn' : '')}>
                    <input
                      type="checkbox"
                      checked={!totals}
                      onChange={(e) => includeTotals(!e.target.checked)}
                    />
                    {totals
                      ? '已计入 ' + totalRows + ' 行合计，金额可能重复'
                      : '排除合计和小计 · ' + totalRows + ' 行'}
                  </label>
                )}
                {stats.repeats > 0 && (
                  <label className="imp-check">
                    <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
                    合并同组重复 ID，保留首条非空值
                  </label>
                )}
                {skipHeader && (
                  <label className="imp-check">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    记住相同表头的字段对应
                  </label>
                )}
              </>
            )}
            <textarea
              placeholder={mode === 'markdown' ? '在这里粘贴 AI 对话或大纲' : '也可以直接粘贴表格内容'}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                reset()
              }}
            />
            <div className="imp-row">
              <button
                onClick={() => {
                  setDraft(examples[mode])
                  void parse(examples[mode], true)
                }}
              >
                试用示例
              </button>
              <button className="chosen" disabled={!draft.trim() || busy} onClick={() => parse(draft)}>
                预览内容
                <ChevronRight size={15} />
              </button>
            </div>
            {data && data.kind === 'xlsx' && <p>长商品编号请用文本保存。嵌入图片不参与导入。</p>}
            {request.image && (
              <button
                className="new"
                onClick={() => {
                  close()
                  asImage(request.image!)
                }}
              >
                改为粘贴截图
              </button>
            )}
          </div>
          <div className="imp-preview">
            <div className="imp-row">
              <b>{data && !outline ? '字段对应' : '结构预览'}</b>
              {data && !outline && (
                <button className="imp-reset" onClick={() => setup(data, false)}>
                  {recalled ? '恢复自动识别' : '重置对应'}
                </button>
              )}
            </div>
            {busy ? (
              <p>读取中…</p>
            ) : (
              data && (
                <>
                  <p>
                    {data.kind} · {data.rows.length} 行数据 ·{' '}
                    {outline
                      ? '直接按序号还原'
                      : roles.filter((r) => r !== 'skip').length + ' / ' + roles.length + ' 列已对应'}
                  </p>
                  {outline && <p>恢复节点层级与表内字段。连线、排版及内嵌图片请使用原生副本恢复。</p>}
                  {!outline && hint && (
                    <p className="imp-hint" title={hint}>
                      {hint}
                    </p>
                  )}
                  {data.notice && <p className="imp-tip">{data.notice}</p>}
                  {!outline && (
                    <div className="imp-cols">
                      {data.headers.map((h, i) => (
                        <div key={i}>
                          <span title={h}>
                            <b>{skipHeader ? h : '第 ' + (i + 1) + ' 列'}</b>
                            <small>{(skipHeader ? data.rows[0]?.[i] : h) || '—'}</small>
                          </span>
                          <ArrowRight size={13} />
                          <select
                            className="yz-field"
                            aria-label={'第' + (i + 1) + '列用途'}
                            value={roles[i] || 'skip'}
                            onChange={(e) => {
                              map(roles.map((s, j) => (i === j ? e.target.value : s)))
                              setRecalled(false)
                              setHint('')
                            }}
                          >
                            {Object.entries(labels).map(([k, v]) => (
                              <option value={k} key={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )
            )}
            {!!(message || parsed.problem) && <p role="alert">{message || parsed.problem}</p>}
            {parsed.count > 0 ? (
              <>
                <div className="imp-summary">
                  {data && <>采用 {stats.used} 行 · </>}预计新增 {parsed.count} 个节点 · 部分预览
                </div>
                {data && (
                  <>
                    {stats.skipped > 0 && <p className="imp-warn">另有 {stats.skipped} 行未命中所选字段</p>}
                    {stats.repeats > 0 && (
                      <p className="imp-hint">
                        同组重复编号 {stats.repeats} 行，
                        {merge ? '将合并 ' + stats.merged + ' 行' : '已逐行保留'}
                      </p>
                    )}
                    {stats.raw > 0 && (
                      <p className="imp-hint">{stats.raw} 个区间或文本值已存备注，未作数值计算</p>
                    )}
                    {ad && (
                      <div className="imp-totals">
                        <div>
                          配对 {ad.count} 条 · 花费 <b>{money(ad.count ? ad.spend : undefined)}</b> · 成交{' '}
                          <b>{money(ad.count ? ad.revenue : undefined)}</b>
                        </div>
                        <div>
                          投产比 <b>{ratio(ad.roas)}</b>
                          {ad.missing > 0 && (
                            <span className="imp-warn"> · {ad.missing} 条缺花费或归因成交额</span>
                          )}
                        </div>
                      </div>
                    )}
                    {!outline &&
                      roles.includes('paid') &&
                      roles.includes('spend') &&
                      !roles.includes('revenue') && <p>支付金额与广告归因不同，未自动计入投产比。</p>}
                    {stats.used > parsed.count && !merge && (
                      <p className="imp-warn">同名层级会合并，若需逐行保留请指定一列作为节点名称。</p>
                    )}
                  </>
                )}
                <div className="imp-tree">{parsed.topics.slice(0, 6).map((n) => preview(n, 0))}</div>
              </>
            ) : (
              !message &&
              !busy &&
              !parsed.problem && (
                <div className="imp-empty">
                  <Table2 size={30} />
                  选择文件或试用示例，确认后写入导图
                </div>
              )
            )}
          </div>
        </div>
        <div className="imp-bottom">
          <button className={!sheet ? 'chosen' : ''} onClick={() => setSheet(false)} title={destination}>
            {!sheet && <Check size={15} />}插入「{destination.slice(0, 10)}」下
          </button>
          <button className={sheet ? 'chosen' : ''} onClick={() => setSheet(true)}>
            {sheet && <Check size={15} />}新建画布
          </button>
          {onRefresh && data && !outline && (
            <button className="imp-refresh" disabled={busy || !parsed.count} onClick={() => commit(true)}>
              刷新数据
            </button>
          )}
          <button className="yz-btn yz-main blue" disabled={busy || !parsed.count} onClick={() => commit()}>
            确认导入
          </button>
        </div>
      </div>
    </div>
  )
}
