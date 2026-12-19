import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Square,
} from 'lucide-react'
import { type AIConfig, type ChatMessage, answerLines, askAI, deepseekDefaults, requestPreview } from './ai29'
import { type AIRange, prepareMap, scopeHint, rangeNames } from './mapContext29'
import type { Page } from './data'
import type { Topic } from './layout'
import { useControls } from './controls'

type Props = {
  topic: Topic
  sheetId: string
  sheet: Page
  pages: Page[]
  sessionId: number
  topicRequest: number
  visible: boolean
  onClose: () => void
  onInsert: (id: string, lines: string[], asTasks: boolean) => boolean
}
// The receipt describes only the request that produced this answer. chatWindow
// serializes role/content, so it never sends these local labels to a provider.
type Turn = ChatMessage & { receipt?: string }
const prompts = [
  ['拆解运营目标', '把目标拆成 3 至 5 个可验证的步骤，每行一个子主题，缺少目标时先向我提问。'],
  [
    '诊断推广表现',
    '请根据已提供的花费、归因成交和点击数据，列出异常和优先核查项。区分事实和猜测，缺少的数字不要估算。',
    'metrics',
  ],
  [
    '策划商品主图',
    '给这款商品设计三种可对照的主图方案，各列一个卖点、构图和验证指标，不虚构产品功效或承诺。',
    'topic',
  ],
  [
    '整理复盘待办',
    '从现有信息中提取下一轮运营待办。每行一项，写清具体动作和验收依据，不虚构日期和负责人。',
    'topic',
  ],
] as const
const ranges = Object.entries(rangeNames) as [AIRange, string][]

function Suggestions({ answer, topic, onInsert }: Pick<Props, 'topic' | 'onInsert'> & { answer: string }) {
  const lines = useMemo(() => answerLines(answer), [answer])
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState(() => lines.map(() => true))
  if (!lines.length) return null
  const selected = lines.filter((_, i) => chosen[i])
  function add(tasks: boolean) {
    if (selected.length && onInsert(topic.id, selected, tasks)) setOpen(false)
  }
  return (
    <div className="ai-pick">
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <Plus size={14} />
        {open ? '收起选项' : '选取回答'}
      </button>
      {open && (
        <div className="ai-options">
          <small>加入「{topic.t}」 · 最多 12 项</small>
          {lines.map((line, i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={chosen[i]}
                onChange={() => setChosen(chosen.map((c, j) => (i === j ? !c : c)))}
              />
              {line}
            </label>
          ))}
          <div className="ai-actions">
            <button onClick={() => setChosen(lines.map(() => selected.length !== lines.length))}>
              {selected.length === lines.length ? '全不选' : '全选'}
            </button>
            <button disabled={!selected.length} onClick={() => add(false)}>
              生成子主题
            </button>
            <button disabled={!selected.length} onClick={() => add(true)}>
              生成任务
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function AIChat({
  topic,
  sheetId,
  sheet,
  pages,
  sessionId,
  topicRequest,
  visible,
  onInsert,
  onClose,
}: Props) {
  const [provider, setProvider] = useState<'deepseek' | 'custom'>('deepseek')
  const [config, setConfig] = useState<AIConfig>(() => ({ ...deepseekDefaults }))
  const [settings, setSettings] = useState(false)
  const [preview, setPreview] = useState(false)
  const [mode, setMode] = useState<AIRange>('none')
  const [numbers, setNumbers] = useState(false)
  const [history, setHistory] = useState<Turn[]>([])
  const [answeredSource, setAnsweredSource] = useState('')
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const controls = useControls<HTMLDivElement>(String(settings && visible))
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const request = useRef<AbortController | null>(null)
  const question = draft.trim()
  const [okPartial, confirmPartial] = useState(false)
  const handledTopic = useRef(topicRequest)
  const previousSource = useRef('')
  const context = useMemo(
    () => prepareMap(topic, visible ? mode : 'none', numbers, sheet, pages),
    [visible, topic, mode, numbers, sheet, pages],
  )
  const requirement = prompts.find(([, text]) => question === text)?.[2]
  const hint =
    scopeHint(question, mode, topic.id === sheetId) ||
    (requirement && mode === 'none'
      ? '请先选主题或分支，也可以直接在问题里补充资料。'
      : requirement === 'metrics' && !numbers
        ? '请勾选「附带经营数字」，或在问题里填写推广数据。'
        : requirement === 'metrics' && !context.metrics
          ? '没有可用的经营数字。请换个范围，或在问题里填写推广数据。'
          : '')
  const rangeTitle =
    mode === 'map'
      ? '全部 ' + pages.length + ' 张画布'
      : mode === 'sheet'
        ? sheet.title || sheet.root.t
        : topic.t
  const coverage = context.sent + '/' + context.total + ' 个节点'
  const blocked = !!hint || (mode !== 'none' && (!context.sent || (context.partial && !okPartial)))
  const messages = useMemo<Turn[]>(
    () => (question ? [...history, { role: 'user', content: question }] : history),
    [question, history],
  )
  const payload = useMemo(() => {
    if (!visible) return {}
    try {
      return { data: requestPreview(config, messages, context) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : '请检查服务地址和模型名称' }
    }
  }, [config, messages, context, visible])
  const isOfficial = provider === 'deepseek'
  const noKey = !config.apiKey.trim()
  const local =
    !!payload.data && /^(localhost|\[::1\]|127(?:\.\d{1,3}){3})$/.test(new URL(payload.data.url).hostname)

  function abort() {
    const controller = request.current
    request.current = null
    controller?.abort()
  }
  function stop() {
    abort()
    setBusy(false)
  }
  function clear(resetDraft = false) {
    stop()
    setPreview(false)
    confirmPartial(false)
    setHistory([])
    setAnsweredSource('')
    setError('')
    if (resetDraft) setDraft('')
  }
  function restart() {
    clear(true)
    setMode('none')
    setNumbers(false)
  }
  function chooseMode(next: AIRange) {
    if (mode === next) return
    clear()
    setMode(next)
    setNumbers(false)
    confirmPartial(false)
  }
  // A file reload can reuse all IDs. Keep credentials in memory while resetting the conversation.
  useLayoutEffect(() => {
    restart()
    return abort
  }, [sessionId, sheetId])
  useLayoutEffect(() => {
    if (handledTopic.current !== topicRequest) {
      handledTopic.current = topicRequest
      clear()
      setNumbers(false)
      setMode('topic')
      setSettings(false)
      input.current?.focus()
    } else if (mode === 'branch' || mode === 'topic') {
      clear()
      setMode('none')
      setNumbers(false)
    }
  }, [topic.id, topicRequest])
  useLayoutEffect(() => {
    if (!visible) {
      stop()
      setSettings(false)
      setPreview(false)
    }
  }, [visible])
  useLayoutEffect(() => {
    if (!visible) return
    if (previousSource.current !== context.text) {
      previousSource.current = context.text
      confirmPartial(false)
      // Ordinary edits (including accepting only part of an answer) update the
      // next request's context. The explicit scope/session handlers clear history.
      if (request.current) {
        stop()
        setError('导图已更新，已停止等待旧回复。请核对发送预览后重试。')
      }
    }
  }, [context.text, visible])
  useLayoutEffect(() => {
    const panel = log.current
    if (panel) panel.scrollTop = preview || (!history.length && !busy) ? 0 : panel.scrollHeight
  }, [history, busy, preview, settings, visible])

  async function send() {
    if (blocked || !visible || !question || settings || request.current || !payload.data) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setPreview(false)
    try {
      const reply = await askAI(config, messages, context, controller.signal)
      if (request.current !== controller) return
      const receipt =
        mode === 'none'
          ? '未附带导图'
          : rangeNames[mode] + ' · ' + coverage + (context.partial ? ' · 节选' : '')
      setHistory([...messages, { role: 'assistant', content: reply, receipt }])
      setAnsweredSource(context.text)
      setDraft('')
    } catch (e) {
      if (request.current === controller)
        setError(e instanceof Error ? e.message : '请求失败，请检查配置后重试')
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }
  function changeEndpoint(baseUrl: string) {
    restart()
    setConfig({ ...config, baseUrl, apiKey: '' })
  }
  function configure() {
    stop()
    setPreview(false)
    setSettings(!settings)
  }
  if (!visible) return null
  return (
    <div className="ai-chat29">
      <div className="ai-head">
        <Sparkles size={17} />
        <strong>AI 对话</strong>
        <button
          title="新对话"
          aria-label="新对话"
          onClick={() => {
            restart()
            setSettings(false)
          }}
        >
          <Plus size={17} />
        </button>
        <button title="模型设置" aria-label="模型设置" aria-pressed={settings} onClick={configure}>
          <Settings2 size={17} />
        </button>
        <button
          title="收起 AI 对话"
          aria-label="收起 AI 对话"
          onClick={() => {
            stop()
            onClose()
          }}
        >
          <ChevronLeft size={17} />
        </button>
      </div>
      {settings && visible ? (
        <div className="ai-settings" ref={controls}>
          <h4>模型设置</h4>
          <label>
            服务商
            <select
              aria-label="服务商"
              value={provider}
              onChange={(e) => {
                const official = e.currentTarget.value === 'deepseek'
                restart()
                setProvider(official ? 'deepseek' : 'custom')
                setConfig(
                  official ? { ...deepseekDefaults, apiKey: '' } : { baseUrl: '', model: '', apiKey: '' },
                )
              }}
            >
              <option value="deepseek">DeepSeek</option>
              <option value="custom">自定义（OpenAI 兼容）</option>
            </select>
          </label>
          <label>
            API 地址
            <input
              aria-label="API 地址"
              autoComplete="off"
              readOnly={isOfficial}
              value={config.baseUrl}
              onChange={(e) => changeEndpoint(e.currentTarget.value)}
              spellCheck={false}
              placeholder="https://example.com/v1"
            />
          </label>
          <label>
            模型名称
            <input
              aria-label="模型名称"
              autoComplete="off"
              value={config.model}
              onChange={(e) => {
                clear()
                setConfig({ ...config, model: e.currentTarget.value })
              }}
              spellCheck={false}
              placeholder="填写服务商提供的模型 ID"
            />
          </label>
          {isOfficial && (
            <div className="ai-presets">
              {[deepseekDefaults.model, 'deepseek-v4-pro'].map((model) => (
                <button
                  key={model}
                  aria-pressed={config.model === model}
                  onClick={() => {
                    if (config.model !== model) {
                      clear()
                      setConfig({ ...config, model })
                    }
                  }}
                >
                  {model}
                </button>
              ))}
            </div>
          )}
          <label>
            API Key
            <input
              type="password"
              aria-label="API Key"
              value={config.apiKey}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                clear()
                setConfig({ ...config, apiKey: e.currentTarget.value })
              }}
              placeholder={isOfficial ? '输入 DeepSeek API Key' : '按服务要求填写密钥'}
            />
          </label>
          <small>
            {!isOfficial && '本机回环服务允许留空密钥，远程服务需 HTTPS 和密钥。'}
            密钥只留在本次运行内存。切换服务商或地址会清空密钥和对话。仅使用可信服务，调用可能产生费用。
          </small>
          {payload.error && <p role="alert">{payload.error}</p>}
          <div className="ai-actions">
            <button
              disabled={!config.apiKey}
              onClick={() => {
                clear()
                setConfig({ ...config, apiKey: '' })
              }}
            >
              清除密钥
            </button>
            <button className="blue" onClick={configure}>
              完成设置
            </button>
          </div>
        </div>
      ) : (
        <>
          <button className="ai-model" onClick={configure}>
            <span>
              {isOfficial ? 'DeepSeek' : '自定义'} · {config.model || '未填模型'}
            </span>
            <small>{noKey && !local ? '设置密钥' : '设置'}</small>
            <ChevronRight size={14} />
          </button>
          <div className="ai-log" ref={log}>
            {preview ? (
              <div className="ai-view">
                <h4>本次发送内容</h4>
                <small>
                  模型 {config.model} · {rangeNames[mode]}
                  {mode !== 'none' ? ' · ' + coverage : ''}
                  。含近期对话。标题和问题可能含敏感信息，切换范围会清空对话。不会附带备注、图片、附件或原始表格。
                </small>
                {payload.data?.messages.map((m, i) => (
                  <div key={i}>
                    <strong>
                      {m.role === 'system' ? '系统提示' : m.role === 'user' ? '提问' : '历史回复'}
                    </strong>
                    <p>{m.content}</p>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {!history.length && !busy && (
                  <div className="ai-intro">
                    <h4>从一个问题开始</h4>
                    <small>先选问法，再点发送。可预览标题和对话记录。</small>
                    <div className="ai-quick29">
                      <button
                        onClick={() => {
                          chooseMode('sheet')
                          setDraft('总结一下当前的思维导图')
                          input.current?.focus()
                        }}
                      >
                        总结当前画布
                      </button>
                      <button
                        onClick={() => {
                          chooseMode('map')
                          setDraft('总结整份思维导图，按画布列出主要分支和要点。')
                          input.current?.focus()
                        }}
                      >
                        总结整份导图
                      </button>
                    </div>
                    {prompts.map(([title, prompt]) => (
                      <button
                        key={title}
                        onClick={() => {
                          setError('')
                          setDraft(prompt)
                          input.current?.focus()
                        }}
                      >
                        {title}
                        <CornerUpLeft size={14} />
                      </button>
                    ))}
                  </div>
                )}
                {history.map((m, i) => (
                  <div className={'ai-' + m.role} key={i}>
                    <p>{m.content}</p>
                    {m.role === 'assistant' && (
                      <>
                        <small className="ai-receipt29">{m.receipt}</small>
                        <Suggestions answer={m.content} topic={topic} onInsert={onInsert} />
                      </>
                    )}
                  </div>
                ))}
                {busy && (
                  <>
                    <div className="ai-user">
                      <p>{question}</p>
                    </div>
                    <p role="status">正在等待模型回复…</p>
                  </>
                )}
              </>
            )}
          </div>
          <div className="ai-compose">
            <div className="seg" role="group" aria-label="发送范围">
              {ranges.map(([value, label]) => (
                <button
                  key={value}
                  className={mode === value ? 'on' : ''}
                  aria-pressed={mode === value}
                  onClick={() => chooseMode(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === 'none' ? (
              !hint && <small className="ai-idle29">未附带导图，只发送问题和近期对话</small>
            ) : (
              <>
                <div className="ai-scope">
                  <span title={rangeTitle}>{rangeTitle}</span>
                  <label>
                    <input
                      type="checkbox"
                      checked={numbers}
                      onChange={(e) => {
                        clear()
                        setNumbers(e.currentTarget.checked)
                      }}
                    />
                    附带经营数字
                  </label>
                </div>
                <small className="ai-coverage29">
                  {coverage}
                  {mode === 'topic' ? ' · 只含当前标题' : ' · 含折叠标题'}
                  {mode === 'map' && ' · ' + context.sheets + '/' + pages.length + ' 张画布'}
                </small>
                {context.partial && (
                  <label className="ai-partial29">
                    <input
                      type="checkbox"
                      checked={okPartial}
                      onChange={(e) => confirmPartial(e.currentTarget.checked)}
                    />
                    <span>
                      {[
                        context.total > context.sent ? context.total - context.sent + ' 个节点未附带' : '',
                        context.shortened ? context.shortened + ' 个标题已缩短' : '',
                      ]
                        .filter(Boolean)
                        .join('，')}
                      。确认按节选提问
                    </span>
                  </label>
                )}
              </>
            )}
            {history.length > 0 && answeredSource !== context.text && (
              <small role="status" className="ai-coverage29">
                导图已更新。追问会附带最新内容和近期对话。
              </small>
            )}
            {hint && (
              <div role="status" className="ai-hint29">
                {hint}
              </div>
            )}
            <button
              className="ai-endpoint"
              aria-label="发送预览"
              aria-expanded={preview}
              onClick={() => setPreview(!preview)}
            >
              <span>{payload.data?.url || '请检查模型设置'}</span>
              <b>{preview ? '返回对话' : '发送预览'}</b>
            </button>
            {(error || payload.error) && <p role="alert">{error || payload.error}</p>}
            <div className="ai-draft">
              <textarea
                ref={input}
                aria-label="输入问题"
                placeholder="输入问题，回车换行"
                value={draft}
                rows={3}
                readOnly={busy}
                maxLength={4000}
                onChange={(e) => {
                  setError('')
                  setDraft(e.currentTarget.value)
                }}
              />
              <div className="ai-actions">
                <small>{draft.length} / 4000</small>
                {busy ? (
                  <button onClick={stop}>
                    <Square size={13} />
                    停止
                  </button>
                ) : (
                  <button className="blue" disabled={blocked || !question || !payload.data} onClick={send}>
                    <Send size={14} />
                    {error ? '重试' : '发送'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
