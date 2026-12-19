import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeDollarSign,
  ChartNoAxesCombined,
  Check,
  Calculator,
  TrendingUp,
  ClipboardCheck,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  Focus,
  Headphones,
  Images,
  ListTree,
  Maximize,
  Megaphone,
  MousePointer2,
  Package,
  Plug,
  Plus,
  Search,
  ShoppingBag,
  Table2,
  TextCursorInput,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { Topic } from './layout'
import {
  adTotals,
  amount,
  guideTitle,
  keywordGroups,
  kinds,
  makeGuide,
  money,
  profit,
  ratio,
  snapshot,
  type Guide,
  type Product,
} from './commerce'

import { Diagnostic, Formula, Trends } from './insights'
export type Props = {
  root: Topic
  target?: Topic
  openImport: (mode: 'table' | 'markdown' | 'plugin') => void
  update: (id: string, patch: Partial<Topic>) => void
  insert: (items: Topic[]) => void
  focus: (id: string) => void
  media: (id: string) => void
  say: (s: string) => void
  tab: string
  onTab: (id: string) => void
}
const tools: [string, string, LucideIcon][] = [
  ['product', '商品卡片', ShoppingBag],
  ['compare', '竞品对照', Table2],
  ['profit', '利润试算', BadgeDollarSign],
  ['ad', '推广投产', ChartNoAxesCombined],
]
const analytics: [string, string, LucideIcon][] = [
  ['trend', '趋势对比', TrendingUp],
  ['formula', '节点公式', Calculator],
  ['diagnostic', '推广诊断', ClipboardCheck],
]
const guides: [Guide, LucideIcon][] = [
  ['keywords', ListTree],
  ['sku', Package],
  ['creative', Images],
  ['service', Headphones],
  ['event', Megaphone],
  ['review', ClipboardList],
]
const sources: [Parameters<Props['openImport']>[0], string, LucideIcon][] = [
  ['table', 'Excel 表格', FileSpreadsheet],
  ['plugin', '插件数据', Plug],
  ['markdown', 'AI 文本', TextCursorInput],
]
function topics(root: Topic) {
  const list: Topic[] = []
  function walk(n: Topic) {
    list.push(n)
    n.c.forEach(walk)
  }
  walk(root)
  return list
}
function branch(t: string, attrs: Partial<Topic> = {}): Topic {
  return { id: crypto.randomUUID(), t, c: [], ...attrs }
}
function report(fn: () => void, say: Props['say']) {
  try {
    fn()
  } catch (e) {
    say(e instanceof Error ? e.message : '请检查输入内容')
  }
}
type Values = Record<string, string>
function useFields(seed: Record<string, unknown> = {}) {
  const [v, set] = useState<Values>(() =>
    Object.fromEntries(Object.entries(seed).map(([k, s]) => [k, String(s ?? '')])),
  )
  const put = (k: string, value: string) => set((prev) => ({ ...prev, [k]: value }))
  function field(
    key: string,
    label: string,
    placeholder = '',
    type: 'text' | 'number' | 'textarea' | 'date' = 'text',
    max = 2000,
  ) {
    const props = {
      placeholder,
      value: v[key] ?? '',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => put(key, e.target.value),
      autoComplete: 'off',
    }
    return (
      <label key={key}>
        {label}
        {type === 'textarea' ? (
          <textarea {...props} maxLength={max} rows={3} />
        ) : (
          <input
            {...props}
            type={type}
            onInput={type === 'date' ? (e) => put(key, e.currentTarget.value) : undefined}
            maxLength={max}
            min={type === 'number' ? 0 : undefined}
            step={type === 'number' ? 'any' : undefined}
          />
        )}
      </label>
    )
  }
  return { v, field, set, put }
}
function Selection({ node, adding, focus }: { node: Topic; adding?: boolean; focus: Props['focus'] }) {
  return (
    <button className="cm-selected" title={'定位到 ' + node.t} onClick={() => focus(node.id)}>
      <Focus size={14} />
      {adding ? '插入到' : '所选节点'}
      <b>{node.t}</b>
    </button>
  )
}
function Mode({ create, change, label }: { create: boolean; change: (v: boolean) => void; label: string }) {
  return (
    <div className="cm-mode">
      <button aria-pressed={!create} onClick={() => change(false)}>
        当前节点
      </button>
      <button aria-pressed={create} onClick={() => change(true)}>
        新建{label}
      </button>
    </div>
  )
}

function ProductForm({ p, node }: { p: Props; node?: Topic }) {
  const { v, field } = useFields({ ...node?.product, name: node?.t, note: node?.note, url: node?.url })
  const [photo, setPhoto] = useState<Pick<Topic, 'pic' | 'pw' | 'ratio'>>({})
  const [pending, wait] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const pic = node?.pic || photo.pic
  async function load(f: File) {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type) || !f.size || f.size > 8 * 1024 * 1024)
      return p.say('请选择 8 MB 以内的 PNG、JPG、WebP 或 GIF')
    wait(true)
    try {
      const src = await new Promise<string>((ok, fail) => {
        const r = new FileReader()
        r.onload = () => ok(String(r.result))
        r.onerror = fail
        r.readAsDataURL(f)
      })
      const img = new Image()
      img.src = src
      await img.decode()
      const ratio = img.naturalWidth / img.naturalHeight
      if (ratio < 0.1 || ratio > 10) throw Error()
      setPhoto({ pic: src, pw: Math.max(40, Math.min(142, Math.round(138 * ratio))), ratio })
    } catch {
      p.say('无法读取图片，请换一张常规比例的主图')
    } finally {
      wait(false)
    }
  }
  function save() {
    if (!v.name.trim()) throw Error('请填写商品名称')
    const product: Product = {
      ...node?.product,
      platform: v.platform?.trim(),
      shop: v.shop?.trim(),
      sku: v.sku?.trim(),
      price: amount(v.price),
      sales: amount(v.sales),
      point: v.point?.trim(),
      imageUrl: v.imageUrl?.trim(),
    }
    const attrs = { product, note: v.note?.trim() || undefined, url: v.url?.trim() || undefined }
    if (node) p.update(node.id, { ...attrs, t: v.name.trim() })
    else p.insert([branch(v.name.trim(), { ...attrs, ...photo })])
  }
  return (
    <>
      {field('name', '商品名称', '例如 500 mL 通勤杯', 'text', 1000)}
      <button className="cm-photo" onClick={() => (node ? p.media(node.id) : file.current?.click())}>
        {pic ? <img src={pic} alt="主图" /> : <Images size={25} />}
        <span>{pending ? '读取主图中…' : pic ? '更换主图' : '添加本地主图'}</span>
      </button>
      {pic && (
        <button
          className="cm-link"
          onClick={() =>
            node ? p.update(node.id, { pic: undefined, pw: undefined, ratio: undefined }) : setPhoto({})
          }
        >
          移除主图
        </button>
      )}
      <input
        type="file"
        ref={file}
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void load(f)
          e.target.value = ''
        }}
      />
      <div className="cm-pair">
        {field('platform', '平台', '淘宝')}
        {field('shop', '店铺', '店铺名称')}
        {field('price', '到手价（元）', '实付价', 'number')}
        {field('sales', '销量', '按同一周期', 'number')}
      </div>
      {field('sku', '商品编号 / SKU', '保留编号前导零')}
      {field('url', '商品链接', 'https://…')}
      {v.imageUrl && field('imageUrl', '来源图地址（仅保留链接）', '', 'text', 6000)}
      {field('point', '核心卖点', '主图最想传达的信息')}
      {field('note', '备注', '规格差异、操作记录…', 'textarea', 100000)}
      <button className="cm-primary" disabled={pending || !v.name.trim()} onClick={() => report(save, p.say)}>
        <Check size={16} />
        {node ? '保存商品卡片' : '添加商品卡片'}
      </button>
      {node?.product && (
        <>
          <button
            className="cm-link"
            disabled={pending}
            onClick={() =>
              report(() => {
                const before = { ...node.product, name: node.t, note: node.note, url: node.url }
                if (Object.entries(v).some(([k, x]) => x !== String(before[k as keyof typeof before] ?? '')))
                  save()
                p.onTab('profit')
              }, p.say)
            }
          >
            保存并查看利润试算 <ArrowRight size={13} />
          </button>
          <button
            className="cm-link"
            title="移除商品资料及成本设置，保留普通节点与图片"
            onClick={() => p.update(node.id, { product: undefined })}
          >
            移除商品资料
          </button>
        </>
      )}
    </>
  )
}

const financial = [
  ['price', '到手价'],
  ['cost', '商品成本'],
  ['pack', '包装费'],
  ['shipping', '运费'],
  ['promo', '推广费'],
  ['fee', '平台费率 %'],
] as const
function readFinance(v: Values) {
  const a: Product = {}
  for (const [key] of financial) a[key] = amount(v[key])
  if ((a.fee ?? 0) >= 100) throw Error('平台费率应低于 100%')
  return a
}
function ProfitForm({ p, node }: { p: Props; node?: Topic }) {
  const { v, field, set } = useFields({ ...node?.product, name: node?.t })
  let current: Product = {},
    alternate: Product = {},
    error = ''
  try {
    current = readFinance(v)
    alternate = readFinance({ ...v, price: v.other || v.price, promo: v.otherPromo || v.promo })
  } catch (e) {
    error = (e as Error).message
  }
  const a = profit(current),
    b = v.other || v.otherPromo ? profit(alternate) : undefined
  const cols = [a, b]
  const metric = (label: string, fn: (i: NonNullable<typeof a>) => string) => (
    <tr>
      <td>{label}</td>
      {cols.map((c, i) => (
        <td className={c && c.value < 0 ? 'cm-loss' : ''} key={i}>
          {c ? fn(c) : '—'}
        </td>
      ))}
    </tr>
  )
  function save() {
    const product = { ...node?.product, ...current }
    if (node) p.update(node.id, { product })
    else p.insert([branch(v.name?.trim() || '商品利润试算', { product })])
  }
  return (
    <>
      {!node && field('name', '方案名称', '商品利润试算')}
      <p>每件按元计。到手价、成本必填，其余留空按 0 计算。费率输入 5 即 5%。</p>
      <div className="cm-pair">
        {financial.map(([k, label], i) => field(k, label, i < 2 ? '必填' : '0', 'number'))}
      </div>
      <h4>对照方案 B</h4>
      <div className="cm-pair">
        {field('other', '到手价 B', '沿用 A', 'number')}
        {field('otherPromo', '推广费 B', '沿用 A', 'number')}
      </div>
      {error && <p className="cm-loss">{error}</p>}
      <table className="cm-calc">
        <thead>
          <tr>
            <th>试算结果</th>
            <th>方案 A</th>
            <th>方案 B</th>
          </tr>
        </thead>
        <tbody>
          {metric('单件利润', (v) => money(v.value))}
          {metric('利润率', (v) => (v.margin == null ? '—' : v.margin.toFixed(2) + '%'))}
          {metric('保本价', (v) => money(v.floor))}
          {metric('保本投产比', (v) => (v.roas == null ? '不可达' : ratio(v.roas)))}
        </tbody>
      </table>
      {a && b && (
        <button
          className="cm-secondary"
          onClick={() =>
            set({
              ...v,
              other: v.price,
              otherPromo: v.promo || '0',
              price: v.other || v.price,
              promo: v.otherPromo || v.promo,
            })
          }
        >
          交换 A 和 B
        </button>
      )}
      <button className="cm-primary" disabled={!a || !!error} onClick={() => report(save, p.say)}>
        {node ? '保存方案 A 到节点' : '新增方案 A'}
      </button>
      {a && b && (
        <button
          className="cm-link"
          onClick={() =>
            p.insert([
              branch((v.name?.trim() || '商品') + ' · 方案 B', {
                product: { ...node?.product, ...alternate },
              }),
            ])
          }
        >
          将方案 B 另存为子节点
        </button>
      )}
      <details>
        <summary>计算方法</summary>
        <p>
          单件利润按到手价扣除成本、包装、运费、推广和平台费。利润率按到手价计算。保本价含本次推广费，按分向上取整。保本投产比按到手价除以可承受推广费，后者为扣除成本、包装、运费和平台费后的余额。余额不足时无法靠推广保本。未计退款及其他成本。
        </p>
      </details>
    </>
  )
}

function Ads({ p, node }: { p: Props; node?: Topic }) {
  const { v, field } = useFields({ ...node?.ad, name: node?.t })
  const homes = useMemo(() => adTotals(p.root), [p.root])
  const main = homes.get(p.root.id),
    selected = node && homes.get(node.id)
  let ad: Topic['ad'],
    error = ''
  try {
    ad = { spend: amount(v.spend), revenue: amount(v.revenue), target: amount(v.target) }
  } catch (e) {
    error = (e as Error).message
  }
  const roas = ad?.spend && ad?.revenue != null ? ad.revenue / ad.spend : undefined
  function save() {
    if (node) p.update(node.id, { ad })
    else p.insert([branch(v.name?.trim() || '推广计划', { ad })])
  }
  return (
    <>
      <div className="cm-totals">
        <b>本画布投产比</b>
        <strong>{ratio(main?.roas)}</strong>
        <div>
          {main?.missing ? '已配对 ' : ''}花费 {money(main?.count ? main.spend : undefined)} · 成交{' '}
          {money(main?.count ? main.revenue : undefined)}
        </div>
        {!!main?.missing && <p>有 {main.missing} 条数据不完整，暂不计算总投产比。</p>}
        {!!main?.excluded && <p>父级已有汇总，已排除 {main.excluded} 条重复数据。</p>}
      </div>
      <button className="cm-link" onClick={() => p.onTab('diagnostic')}>
        查看已保存的推广诊断 <ArrowRight size={13} />
      </button>
      {!node && field('name', '计划名称', '例如 搜索推广')}
      {selected?.children ? (
        <p>
          选中分支按下级明细汇总。{selected.count} 条完整记录，投产比 {ratio(selected.roas)}。
          {node?.ad?.spend != null ? '此节点原有金额未计入汇总。' : ''}
        </p>
      ) : (
        <>
          <div className="cm-pair">
            {field('spend', '花费（元）', '0.00', 'number')}
            {field('revenue', '成交额（元）', '0.00', 'number')}
          </div>
          <div className="cm-value">
            当前投产比 <b>{ratio(roas)}</b>
          </div>
        </>
      )}
      {field('target', '目标投产比', '可留空，如 3.0', 'number')}
      {error && <p className="cm-loss">{error}</p>}
      <button
        className="cm-primary"
        disabled={!ad || (!node && !v.spend && !v.revenue && !v.target)}
        onClick={() => report(save, p.say)}
      >
        {node ? '保存推广设置' : '新增推广计划'}
      </button>
      {node?.ad && (
        <button className="cm-link" onClick={() => p.update(node.id, { ad: undefined })}>
          清除本节点推广设置
        </button>
      )}
      <p>
        目标向下继承，可单独设置。低于目标标橙，达标标绿，手动配色优先。请使用同一时段、同一归因口径且无重复的明细。
      </p>
      <p>汇总采用总成交额 ÷ 总花费，花费为零时不计算。单条记录缺金额时，从合计中排除并暂停计算总投产比。</p>
      <button className="cm-secondary" onClick={() => p.openImport('table')}>
        从表格导入明细
      </button>
    </>
  )
}

function RecordEditor(p: Props) {
  const [create, change] = useState(!p.target || (p.target === p.root && !p.target.product && p.tab !== 'ad'))
  const node = create ? undefined : p.target
  const key = JSON.stringify([p.tab, node?.id, node?.t, node?.product, node?.ad, node?.url, node?.note])
  return (
    <>
      {p.target && <Mode create={create} change={change} label={p.tab === 'ad' ? '计划' : '商品'} />}
      <Selection node={p.target || p.root} adding={create} focus={p.focus} />
      {p.tab === 'product' ? (
        <ProductForm p={p} node={node} key={key} />
      ) : p.tab === 'ad' ? (
        <Ads p={p} node={node} key={key} />
      ) : (
        <ProfitForm p={p} node={node} key={key} />
      )}
    </>
  )
}

function Compare({ p, items }: { p: Props; items: Topic[] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [expanded, expand] = useState(false)
  const [photos, showPhotos] = useState(false)
  const [copied, markCopied] = useState('')
  const [filter, search] = useState('')
  const [sort, order] = useState('')
  const [selected, select] = useState<string[]>([])
  const [page, setPage] = useState(0)
  const visible = items.filter((t) =>
    [t.t, t.product?.platform, t.product?.shop, t.product?.sku, t.product?.point]
      .join(' ')
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  )
  if (sort === 'price')
    visible.sort((a, b) => (a.product!.price ?? Infinity) - (b.product!.price ?? Infinity))
  if (sort === 'sales') visible.sort((a, b) => (b.product!.sales ?? -1) - (a.product!.sales ?? -1))
  const chosen = visible.filter((t) => selected.includes(t.id))
  const cur = Math.min(page, Math.max(0, Math.ceil(visible.length / 40) - 1)),
    rows = visible.slice(cur * 40, cur * 40 + 40)
  function view(t: Topic) {
    dialog.current?.close()
    p.focus(t.id)
    p.onTab('product')
  }
  function generate() {
    report(() => {
      const result = snapshot(chosen.length ? chosen : visible)
      p.insert([result])
      dialog.current?.close()
    }, p.say)
  }
  function table(large = false) {
    return (
      <>
        <div className="cm-find">
          <Search size={15} />
          <input
            aria-label="搜索商品"
            value={filter}
            placeholder="名称、店铺或编号"
            onChange={(e) => {
              search(e.target.value)
              setPage(0)
            }}
          />
          {large ? (
            <div className="cm-mode">
              {['导图顺序', '低价优先', '销量优先'].map((name, i) => {
                const key = ['', 'price', 'sales'][i]
                return (
                  <button
                    key={name}
                    aria-pressed={sort === key}
                    onClick={() => {
                      order(key)
                      setPage(0)
                    }}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
          ) : (
            <select
              aria-label="对照排序"
              value={sort}
              onChange={(e) => {
                order(e.target.value)
                setPage(0)
              }}
            >
              <option value="">导图顺序</option>
              <option value="price">低价优先</option>
              <option value="sales">销量优先</option>
            </select>
          )}
        </div>
        {large && (
          <div className="cm-mode">
            <button aria-pressed={!photos} onClick={() => showPhotos(false)}>
              明细对照
            </button>
            <button aria-pressed={photos} onClick={() => showPhotos(true)}>
              主图并排
            </button>
          </div>
        )}
        {large && photos ? (
          <>
            <p>对照已嵌入的本地主图。远程图片链接不会自动访问。点击商品可添加主图。</p>
            <div className="cm-wall">
              {(chosen.length ? chosen.slice(0, 50) : rows).map((t) => (
                <button key={t.id} onClick={() => view(t)}>
                  {t.pic ? (
                    <img src={t.pic} alt={t.t + ' 主图'} />
                  ) : (
                    <div>
                      <Images size={25} />
                      添加本地主图
                    </div>
                  )}
                  <b>{t.t}</b>
                  <span>
                    {money(t.product?.price)} · {t.product?.shop || t.product?.platform || '未填店铺'}
                  </span>
                  <small>{t.product?.point || '未填卖点'}</small>
                </button>
              ))}
            </div>
            {chosen.length > 50 && <p>已选 {chosen.length} 件，最多展示前 50 件。</p>}
            {!visible.length && <p>没有匹配的商品</p>}
          </>
        ) : (
          <div className="cm-tablebox">
            <table className="cm-table">
              <thead>
                <tr>
                  {['选择', '商品', '到手价', '销量', '平台 / 店铺', '编号', '卖点', '备注', '商品链接'].map(
                    (t) => (
                      <th key={t}>{t}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const q = t.product!
                  return (
                    <tr key={t.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={'选择 ' + t.t}
                          checked={selected.includes(t.id)}
                          onChange={(e) =>
                            select(
                              e.target.checked ? [...selected, t.id] : selected.filter((id) => id !== t.id),
                            )
                          }
                        />
                      </td>
                      <td>
                        <button onClick={() => view(t)}>
                          {t.pic && <img src={t.pic} alt="" />}
                          {t.t}
                        </button>
                      </td>
                      <td>{money(q.price)}</td>
                      <td>{q.sales ?? '—'}</td>
                      <td>{[q.platform, q.shop].filter(Boolean).join(' / ') || '—'}</td>
                      <td>{q.sku || '—'}</td>
                      <td>{q.point || '—'}</td>
                      <td>{t.note || '—'}</td>
                      <td>
                        {t.url ? (
                          <button
                            title={t.url}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(t.url!)
                                markCopied(t.id)
                              } catch {
                                view(t)
                                p.say('请在商品卡片中选择并复制链接')
                              }
                            }}
                          >
                            {copied === t.id ? '已复制' : '复制链接'}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!visible.length && <p>没有匹配的商品</p>}
          </div>
        )}
        {visible.length > 40 && !(large && photos && chosen.length) && (
          <div className="cm-value">
            <button disabled={!cur} onClick={() => setPage(cur - 1)}>
              上一页
            </button>
            {cur + 1} / {Math.ceil(visible.length / 40)}
            <button disabled={cur * 40 + 40 >= visible.length} onClick={() => setPage(cur + 1)}>
              下一页
            </button>
          </div>
        )}
        <button
          className="cm-primary"
          disabled={(chosen.length || visible.length) < 2 || (chosen.length || visible.length) > 50}
          onClick={generate}
        >
          生成对照分支（{chosen.length || visible.length} 件）
        </button>
        <p>可横向滚动。未勾选时使用全部筛选结果，最多 50 件。对照分支保留生成时的数据。</p>
      </>
    )
  }
  return (
    <>
      <Selection node={p.target || p.root} adding focus={p.focus} />
      {items.length ? (
        <>
          <button
            className="cm-secondary"
            onClick={() => {
              showPhotos(false)
              expand(true)
              dialog.current?.showModal()
            }}
          >
            <Maximize size={14} /> 展开对照表 · {items.length} 件
          </button>
          <button
            className="cm-link"
            onClick={() => {
              showPhotos(true)
              expand(true)
              dialog.current?.showModal()
            }}
          >
            <Images size={15} />
            主图并排对照
          </button>
          {!expanded && table()}
        </>
      ) : (
        <p>本画布还没有商品。先添加商品卡片，或导入商品明细，再按价格与销量比较。</p>
      )}
      <button className="cm-secondary" onClick={() => p.onTab('product')}>
        <Plus size={15} />
        商品卡片
      </button>
      <button className="cm-link" onClick={() => p.openImport('plugin')}>
        导入插件数据
      </button>
      <dialog
        ref={dialog}
        onClose={() => expand(false)}
        className="cm-dialog"
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close()
        }}
      >
        <div>
          <div className="cm-head">
            竞品对照
            <button aria-label="关闭对照表" onClick={() => dialog.current?.close()}>
              <X size={17} />
            </button>
          </div>
          {expanded && table(true)}
        </div>
      </dialog>
    </>
  )
}

function Wizard({ p, mode }: { p: Props; mode: Guide }) {
  const { v, field, put } = useFields()
  const groups = useMemo(
    () => (mode === 'keywords' ? keywordGroups(v.terms || '', v.kind) : []),
    [mode, v.terms, v.kind],
  )
  const task = mode !== 'keywords' && mode !== 'sku'
  const total = groups.reduce((sum, g) => sum + g.items.length, 0)
  function submit() {
    report(() => p.insert([makeGuide(mode, v)]), p.say)
  }
  return (
    <>
      <Selection node={p.target || p.root} adding focus={p.focus} />
      {field(
        'name',
        mode === 'sku' ? '商品名称' : mode === 'event' ? '活动名称' : '分支名称',
        guideTitle[mode],
      )}
      {mode === 'keywords' && (
        <>
          <label>
            默认分类
            <select value={v.kind || ''} onChange={(e) => put('kind', e.target.value)}>
              <option value="">按常用词规则归类</option>
              {kinds.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          {field(
            'terms',
            '关键词',
            '保温杯，儿童保温杯\n属性词：轻便，防漏\n使用场景：办公室，露营',
            'textarea',
            60000,
          )}
          <p>
            逗号或换行分隔。用“类别名：关键词”指定分类，同一组内自动去重。按人群、场景、需求、长尾、属性及核心词规则归类，可在导图调整。
          </p>
          {!!p.target?.c.length && (
            <button
              className="cm-secondary"
              onClick={() => put('terms', p.target!.c.map((t) => t.t).join('\n'))}
            >
              读取当前节点的下级名称
            </button>
          )}
          {groups.slice(0, 12).map((g) => (
            <div className="cm-group" key={g.key}>
              <b>
                {g.key} · {g.items.length}
              </b>
              {g.items.slice(0, 6).join('、')}
              {g.items.length > 6 ? '…' : ''}
            </div>
          ))}
        </>
      )}
      {mode === 'sku' && (
        <>
          {field('a', '规格一', '黑色，白色，蓝色')}
          {field('b', '规格二（可选）', '350 mL，500 mL')}
          {field('prefix', '编号前缀', 'SKU')}
          <div className="cm-pair">
            {field('price', '到手价（元）', '可选', 'number')}
            {field('cost', '成本（元）', '可选', 'number')}
          </div>
          <p>
            用逗号分隔各选项，自动组合并生成连续编号。每组最多 200
            款。单款价格和成本可在商品卡片或利润试算里调整。
          </p>
        </>
      )}
      {mode === 'creative' && (
        <>
          {field('question', '买家顾虑', '例如 通勤时横放会漏水吗', 'textarea')}
          {field('proof', '卖点证据', '准备实拍对照与规格资料')}
          {field('a', '主图 A', '保留原图作对照')}
          {field('b', '主图 B', '例如 展示横放后的包内情况')}
          {field('verify', '验证指标', '点击率、支付转化率')}
        </>
      )}
      {mode === 'service' && (
        <>
          {field(
            'question',
            '买家问题（每行一条）',
            '横着放会漏吗\n杯架能放吗 | 补尺寸图 | 观察尺寸退货率',
            'textarea',
            16000,
          )}
          <p>一行可按“问题 | 动作 | 指标”填写。未单独指定时采用下方通用设置。</p>
          {field('action', '通用优化动作', '补充详情页或客服答复')}
          {field('verify', '通用验证指标', '每百访客相关咨询数')}
        </>
      )}
      {mode === 'event' && (
        <>
          <p>各阶段每行一个任务，留空会使用基础清单。</p>
          {field('pre', '提前 7 天 · 筹备期', '确认到手价、库存与报名条件', 'textarea')}
          {field('warm', '提前 3 天 · 预热期', '预热素材和优惠券检查', 'textarea')}
          {field('live', '活动日', '下单链路、库存、客服反馈', 'textarea')}
          {field('after', '次日 · 复盘期', '核对成交和退款，记录改进项', 'textarea')}
        </>
      )}
      {mode === 'review' && (
        <>
          {field('change', '异常指标或变化', '写清周期、对象与指标变化', 'textarea')}
          {field('reason', '原因假设', '例如 部分规格缺货', 'textarea')}
          {field('action', '改进动作（每行一个）', '复核 SKU 库存与到货时间', 'textarea')}
          {field('verify', '复核指标', '对比改动前后同口径的指标')}
        </>
      )}
      {task && (
        <>
          {field('owner', '负责人', '可选', 'text', 100)}
          {field('date', mode === 'event' ? '活动日期' : '任务截止日', '', 'date')}
        </>
      )}
      <button className="cm-primary" onClick={submit}>
        <Plus size={16} />
        {mode === 'keywords'
          ? '生成关键词树' + (total ? ' · ' + total + ' 词' : '')
          : '生成' + guideTitle[mode] + '分支'}
      </button>
      {task && <p>生成的可勾选动作会同步到任务清单。</p>}
    </>
  )
}

export function Commerce(p: Props) {
  const { root, target, onTab, tab, openImport } = p
  const items = useMemo(() => topics(root).filter((t) => !!t.product), [root])
  const pane = useRef<HTMLDivElement>(null)
  useEffect(() => {
    pane.current?.scrollTo(0, 0)
  }, [tab, target?.id])
  const headline = [...tools, ...analytics].find(([id]) => id === tab)?.[1] || guideTitle[tab as Guide]
  return (
    <div
      className="cm-shop"
      ref={pane}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' && !(e.ctrlKey || e.metaKey)) e.stopPropagation()
      }}
    >
      {!headline ? (
        <>
          <div className="cm-tiles">
            {tools.map(([id, label, I]) => (
              <button key={id} aria-label={label} onClick={() => onTab(id)}>
                <I size={21} />
                <span>{label}</span>
                {id === 'compare' && items.length > 0 && <em>{items.length}</em>}
              </button>
            ))}
          </div>
          <div className="cm-sources cm-analysis">
            {analytics.map(([id, label, I]) => (
              <button key={id} onClick={() => onTab(id)}>
                <I size={17} />
                {label}
              </button>
            ))}
          </div>
          <h4>导入数据</h4>
          <div className="cm-sources">
            {sources.map(([id, label, I]) => (
              <button key={id} onClick={() => openImport(id)}>
                <I size={17} />
                {label}
              </button>
            ))}
          </div>
          <h4>生成运营分支</h4>
          {guides.map(([id, I]) => (
            <button className="cm-route" key={id} onClick={() => onTab(id)}>
              <I size={16} />
              {guideTitle[id]}
              <ChevronRight size={14} />
            </button>
          ))}
          {target && (
            <div className="cm-current">
              <MousePointer2 size={14} />
              <span>{target.t}</span>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="cm-head">
            <button title="返回电商工具" onClick={() => onTab('')}>
              <ArrowLeft size={17} />
            </button>
            {headline}
          </div>
          {analytics.some(([id]) => id === tab) ? (
            <div key={tab + (target || root).id}>
              <Selection node={target || root} focus={p.focus} />
              {tab === 'formula' ? (
                <Formula p={p} node={target || root} key={JSON.stringify((target || root).metrics)} />
              ) : tab === 'trend' ? (
                <Trends p={p} node={target || root} />
              ) : (
                <Diagnostic p={p} node={target || root} />
              )}
            </div>
          ) : tab === 'compare' ? (
            <Compare p={p} items={items} />
          ) : tab in guideTitle ? (
            <Wizard key={tab} mode={tab as Guide} p={p} />
          ) : (
            <RecordEditor {...p} key={tab + (target?.id || '')} />
          )}
        </>
      )}
    </div>
  )
}
