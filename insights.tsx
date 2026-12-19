import { useState, useMemo, useEffect, useRef } from 'react'
import type { Topic } from './layout'
import type { Props } from './commerce-panel'
import { money, amount, diagnostics, ratio } from './commerce'
import {
  variables,
  fieldValue,
  evaluate,
  formulaText,
  samples,
  periods,
  trendFields,
  relevant,
  validDate,
  type Trend,
  type Metrics,
} from './metrics'
declare const YzViz: {
  spark(host: HTMLElement, opts: { values: (number | null)[]; format: string }): { destroy: () => void }
}
type Pair = { p: Props; node: Topic }
const presets = [
  ['点击率', '点击 / 展现', true],
  ['每访客订单率', '订单 / 访客', true],
  ['投产比', '归因成交 / 花费', false],
  ['客单价', '支付金额 / 订单', false],
  ['单件利润', '售价 * (1 - 平台费率) - 成本 - 运费 - 包装费 - 单件推广费', false],
] as const
const numeric = [
  ['impressions', '展现'],
  ['clicks', '点击'],
  ['visitors', '访客'],
  ['orders', '订单'],
  ['paid', '支付金额（元）'],
] as const
export function Formula({ p, node }: Pair) {
  const m = node.metrics
  const [values, set] = useState<Record<string, string>>(() =>
    Object.fromEntries(numeric.map(([k]) => [k, String(m?.[k] ?? '')])),
  )
  const [date, day] = useState(m?.date || '')
  const [expr, expression] = useState(m?.formula || ''),
    [label, rename] = useState(m?.label || '')
  const [percent, asRate] = useState(!!m?.percent)
  const input = useRef<HTMLInputElement>(null)
  const out: Metrics = {
    ...m,
    formula: expr.trim() || undefined,
    label: label.trim() || undefined,
    percent,
    date: date || undefined,
  }
  let value: number | undefined,
    problem = '',
    lock = false
  try {
    if (date && !validDate(date)) throw Error('请核对日期')
    for (const [key, name] of numeric) {
      const value = amount(values[key])
      if (value != null && key !== 'paid' && !Number.isInteger(value)) throw Error(name + '应为整数')
      out[key] = value
    }
    if (expr.trim()) value = evaluate(expr, { ...node, metrics: out })
  } catch (e) {
    problem = (e as Error).message
    lock = !/^(缺少|分母)/.test(problem)
  }
  const save = () => {
    if (lock) return
    p.update(node.id, { metrics: out })
    p.say(expr.trim() ? '已保存节点指标' : '已保存节点数据')
  }
  function token(key: string) {
    const box = input.current
    const a = box?.selectionStart ?? expr.length,
      b = box?.selectionEnd ?? a
    if (expr.length - b + a + key.length > 160) return
    expression(expr.slice(0, a) + key + expr.slice(b))
    requestAnimationFrame(() => {
      box?.focus()
      box?.setSelectionRange(a + key.length, a + key.length)
    })
  }
  return (
    <>
      <div className="cm-pills">
        {presets.map(([title, e, b]) => (
          <button
            key={title}
            onClick={() => {
              rename(title)
              expression(e)
              asRate(b)
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <label>
        指标名称
        <input
          placeholder="如 点击率"
          maxLength={32}
          value={label}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <label>
        计算公式
        <input
          ref={input}
          maxLength={160}
          placeholder="点击 / 展现"
          value={expr}
          onChange={(e) => expression(e.target.value)}
        />
      </label>
      <div className="cm-mode">
        {['数值', '百分比'].map((s, i) => (
          <button key={s} aria-pressed={percent === !!i} onClick={() => asRate(!!i)}>
            {s}
          </button>
        ))}
      </div>
      <div className="cm-totals">
        <b>{label || '公式结果'}</b>
        <strong>{formulaText(value, percent)}</strong>
        {problem && <p className="cm-loss">{problem}</p>}
      </div>
      <details>
        <summary>插入变量或运算符</summary>
        <div className="cm-pills">
          {variables.map((k) => (
            <button key={k} onClick={() => token(k)}>
              {k} {fieldValue({ ...node, metrics: out }, k) ?? '—'}
            </button>
          ))}
          {['+', '-', '*', '/', '(', ')'].map((k) => (
            <button key={k} onClick={() => token(k)}>
              {k}
            </button>
          ))}
        </div>
      </details>
      <div className="cm-pair">
        <label>
          数据日期
          <input
            type="date"
            value={date}
            onInput={(e) => day(e.currentTarget.value)}
            onChange={(e) => day(e.target.value)}
          />
        </label>
        {numeric.map(([k, t]) => (
          <label key={k}>
            {t}
            <input
              type="number"
              min="0"
              step={k === 'paid' ? '0.01' : '1'}
              value={values[k]}
              placeholder="未录入"
              onChange={(e) => set({ ...values, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <button className="cm-primary" disabled={lock} onClick={save}>
        保存到当前节点
      </button>
      {m?.formula && (
        <button
          className="cm-link"
          onClick={() => {
            expression('')
            rename('')
            asRate(false)
            p.update(node.id, { metrics: { ...m, formula: undefined, label: undefined, percent: undefined } })
          }}
        >
          删除公式，保留原始数据
        </button>
      )}
      <p>
        只取本节点原始字段。缺值留空，零值填 0。单件利润公式需填全费用，平台费率按小数参与计算。订单 ÷
        访客按笔数计算，不等同于支付买家转化率。
      </p>
    </>
  )
}
const display = (n: number | undefined | null, key: Trend) =>
  n == null
    ? '—'
    : key === 'ctr'
      ? formulaText(n, true)
      : key === 'roas'
        ? ratio(n)
        : ['price', 'paid', 'spend', 'revenue'].includes(key)
          ? money(n)
          : n.toLocaleString('zh-CN', { maximumFractionDigits: 4 })
function Mini({ values, field }: { values: (number | null)[]; field: Trend }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!host.current || typeof YzViz === 'undefined') return
    const handle = YzViz.spark(host.current, {
      values,
      format:
        field === 'ctr'
          ? 'rate'
          : field === 'roas'
            ? 'roi'
            : ['price', 'paid', 'spend', 'revenue'].includes(field)
              ? 'money'
              : 'number',
    })
    return () => handle.destroy()
  }, [values, field])
  return <div className="cm-spark" ref={host} />
}
export function Trends({ p, node }: Pair) {
  const data = useMemo(() => samples(node), [node])
  const choices = useMemo(
    () => (Object.keys(trendFields) as Trend[]).filter((k) => data.some((r) => relevant(r, k))),
    [data],
  )
  const [desired, pick] = useState<Trend>(),
    [span, days] = useState<1 | 7 | 30>(7),
    [end, finish] = useState('')
  const field = desired && choices.includes(desired) ? desired : choices[0] || 'roas'
  const { current, previous, dates } = useMemo(
    () => periods(data, field, span, end),
    [data, field, span, end],
  )
  const complete = [current, previous].every((period) => period.present === span && period.value != null)
  const pct =
    complete && previous.value && current.value != null
      ? (current.value - previous.value) / previous.value
      : undefined
  if (!choices.length)
    return (
      <>
        <p>
          该分支暂无单日数据。导入带单日日期和指标的表格，或在节点公式中录入日期及指标。日期范围和无日期记录不计入趋势。
        </p>
        <button className="cm-primary" onClick={() => p.openImport('table')}>
          导入日期明细
        </button>
        <button className="cm-secondary" onClick={() => p.onTab('formula')}>
          录入节点数据
        </button>
      </>
    )
  const show = (period: typeof current) =>
    period.labels.length ? period.labels[0] + (span > 1 ? ' 至 ' + period.labels.at(-1) : '') : '暂无可比日期'
  const fieldLabel = trendFields[field]
  return (
    <>
      <div className="cm-mode">
        {([1, 7, 30] as const).map((n) => (
          <button key={n} aria-pressed={span === n} onClick={() => days(n)}>
            {n === 1 ? '两日对比' : n + ' 天'}
          </button>
        ))}
      </div>
      <div className="cm-pair">
        <label>
          指标
          <select
            value={field}
            onChange={(e) => {
              pick(e.target.value as Trend)
              finish('')
            }}
          >
            {choices.map((k) => (
              <option key={k} value={k}>
                {trendFields[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          截止日期
          <select value={current.labels.at(-1)} onChange={(e) => finish(e.target.value)}>
            {dates
              .slice()
              .reverse()
              .map((d) => (
                <option key={d}>{d}</option>
              ))}
          </select>
        </label>
      </div>
      <div className="cm-trend">
        <b>
          {fieldLabel} · {current.present}/{span} 天有记录
        </b>
        <strong>{display(current.value, field)}</strong>
        <small>{show(current)}</small>
        {span > 1 && <Mini values={current.values} field={field} />}
        <div className="cm-value">
          上期 · {previous.present}/{span} 天<b>{display(previous.value, field)}</b>
        </div>
        <small>{show(previous)}</small>
        <div className="cm-value">
          较上期
          <b>
            {pct != null
              ? (pct > 0 ? '↑ ' : pct < 0 ? '↓ ' : '') + formulaText(Math.abs(pct), true)
              : !complete
                ? '缺数据，不比较'
                : '上期为零'}
          </b>
        </div>
      </div>
      <p>
        仅计本分支有日期的明细及刷新历史，断日留空。
        {span === 1 ? '上期取上一个有记录的日期。' : '两期按连续自然日划分，缺天仅汇总已录入日。'}
        {field === 'roas'
          ? '总归因成交 ÷ 总花费。'
          : field === 'ctr'
            ? '总点击 ÷ 总展现。'
            : field === 'price'
              ? '按记录取算术平均价。'
              : '按已录入值合计。'}
      </p>
      <button
        className="cm-secondary"
        onClick={() =>
          p.insert([
            {
              id: crypto.randomUUID(),
              t: fieldLabel + ' · 两期对比',
              c: [current, previous].map((period, i) => ({
                id: crypto.randomUUID(),
                t: (i ? '上期 · ' : '本期 · ') + show(period),
                desc: display(period.value, field) + ' · ' + period.present + '/' + span + ' 天有记录',
                c: [],
              })),
              note: '对比时的静态记录，未录入日不补零。',
            },
          ])
        }
      >
        生成对比分支
      </button>
      {[current, previous].map((period, k) => (
        <details key={k} open={k === 0}>
          <summary>{k ? '上期' : '本期'} · 逐日明细</summary>
          {period.labels.map((label, i) => (
            <details key={label} className="cm-day">
              <summary>
                {label}　{display(period.values[i], field)}　{period.groups[i].length} 条
              </summary>
              {period.groups[i].slice(0, 80).map((r) => (
                <button className="cm-drill" key={r.node.id} onClick={() => p.focus(r.node.id)}>
                  {r.node.t}
                  <small>
                    {field === 'roas'
                      ? '归因 ' + money(r.revenue) + ' / 花费 ' + money(r.spend)
                      : field === 'ctr'
                        ? '点击 ' + (r.clicks ?? '—') + ' / 展现 ' + (r.impressions ?? '—')
                        : display(r[field], field)}
                  </small>
                </button>
              ))}
              {period.groups[i].length > 80 && <p>仅列前 80 条，合计包含全部明细。</p>}
            </details>
          ))}
        </details>
      ))}
    </>
  )
}
export function Diagnostic({ p, node }: Pair) {
  const report = useMemo(() => diagnostics(p.root, node), [p.root, node])
  const { total, issues, good, details } = report
  if (!details.length)
    return (
      <>
        <p>暂无推广明细或单件亏损记录。导入推广报表或为节点填写推广花费与归因成交金额。</p>
        <button className="cm-primary" onClick={() => p.openImport('table')}>
          导入推广报表
        </button>
        <button className="cm-secondary" onClick={() => p.onTab('ad')}>
          填写推广数据
        </button>
      </>
    )
  return (
    <>
      <div className="cm-totals">
        <b>分支投产比</b>
        <strong>{ratio(total?.roas)}</strong>
        <div>
          已配对 {total?.count || 0} 条 · 达标 {good} 条
        </div>
        <div>
          花费 {money(total?.count ? total.spend : undefined)} · 归因{' '}
          {money(total?.count ? total.revenue : undefined)}
        </div>
        {!!total?.missing && <p className="cm-loss">{total.missing} 条金额不完整，暂停计算投产比</p>}
        {!!total?.excluded && <p>已排除 {total.excluded} 条父级汇总</p>}
      </div>
      <button className="cm-primary" onClick={() => p.insert([report.generate()])}>
        生成诊断分支{issues.length ? '和待办' : ''}
      </button>
      <p>
        按明细及继承的目标投产比判断。无目标时只标注金额异常和单件亏损。生成结果为静态快照，每组及待办最多各
        30 项。
      </p>
      <h4>待核查 · {issues.length} 项</h4>
      {!issues.length && <p>未发现上述异常。</p>}
      {issues.slice(0, 60).map((r) => (
        <button key={r.node.id + r.problem} className="cm-drill" onClick={() => p.focus(r.node.id)}>
          <b className="cm-loss">{r.problem}</b> {r.name}
          <small>{r.detail}</small>
        </button>
      ))}
      {issues.length > 60 && <p>列出前 60 项，选择分支可缩小范围。</p>}
    </>
  )
}
