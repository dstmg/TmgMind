import React, { useEffect, useRef } from 'react'
import { MessageCircleHeart, X } from 'lucide-react'

// Only the two explicitly supplied, public contact images are bundled.
// Map contents, cache and exports never carry contact information.
declare const AUTHOR_WECHAT: string
declare const AUTHOR_ACCOUNT: string
declare const TMGMIND_LICENSE: string

export function AuthorLetter() {
  const terms = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLDialogElement>(null)
  const [contact, setContact] = React.useState<{ name: string; src: string }>()
  const ref = useRef<HTMLDialogElement>(null)
  const contacts = [
    { name: '个人微信', src: AUTHOR_WECHAT, caption: '聊聊做店和用导图的体验' },
    { name: '公众号', src: AUTHOR_ACCOUNT, caption: '电商腿毛哥' },
  ].filter((item) => item.src)
  useEffect(() => {
    const el = ref.current
    return () => el?.close()
  }, [])
  return (
    <>
      <button
        className="author29"
        title="联系作者"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        <MessageCircleHeart size={20} aria-hidden />
        联系作者
      </button>
      <dialog
        className="letter29"
        ref={ref}
        aria-labelledby="letter-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="letter-page29">
          <div className="letter-bar29">
            <span>
              <MessageCircleHeart size={17} /> 联系作者
            </span>
            <button className="terms291" aria-haspopup="dialog" onClick={() => terms.current?.showModal()}>
              使用许可
            </button>
            <button title="关闭" aria-label="关闭作者寄语" onClick={() => ref.current?.close()}>
              <X size={19} />
            </button>
          </div>
          <div className="letter-body29">
            <h2 id="letter-title">写给每一位做电商的朋友</h2>
            <p>我是电商腿毛哥，做了 15 年电商。这行有多辛苦，大家都知道。</p>
            <p>之前有朋友加我微信，问我用的思维导图在哪里下载。</p>
            <p>
              我找了下，市面上的思维导图软件倒是挺多的，很多都要收费。专门针对电商做过优化的，我还真没找到。
            </p>
            <p>本来人家只是问我要个下载地址，结果我一个不懂代码的，自己做了个思维导图。</p>
            <p>
              2026 年，特别感谢 VIP
              群里的每一位朋友。谢谢大家的支持和鼓励，还有平时在群里的各种分享。是你们让我坚持做了这么多关于电商和
              AI 相关的插件等。
            </p>
            <p>大家在使用过程中遇到任何问题，都可以联系我～</p>
            <p className="wish29">祝每一个用这个思维导图的电商人都能爆单！</p>
            <p className="signed29">—— 电商腿毛哥</p>
          </div>
          <div className="contact29">
            {contacts.map((item) => (
              <figure key={item.name}>
                <button
                  className="qr29"
                  title={'放大' + item.name + '二维码'}
                  aria-label={'放大' + item.name + '二维码'}
                  onClick={() => {
                    setContact(item)
                    preview.current?.showModal()
                  }}
                >
                  <img src={item.src} alt={item.name + '二维码'} />
                </button>
                <figcaption>
                  <b>{item.name}</b>
                  <span>{item.caption}</span>
                </figcaption>
              </figure>
            ))}
            {!AUTHOR_ACCOUNT && (
              <div className="account29">
                在微信搜一搜中查找公众号<b>电商腿毛哥</b>
              </div>
            )}
          </div>
        </div>
      </dialog>
      <dialog
        className="license291"
        aria-label="使用许可"
        ref={terms}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close()
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="letter-bar29">
          <span>使用许可</span>
          <button title="关闭" aria-label="关闭使用许可" onClick={() => terms.current?.close()}>
            <X size={19} />
          </button>
        </div>
        <div className="text291" tabIndex={0}>
          {TMGMIND_LICENSE}
        </div>
      </dialog>
      <dialog
        ref={preview}
        className="qr-preview29"
        aria-label="查看二维码"
        onClick={(e) => {
          if (e.currentTarget === e.target) e.currentTarget.close()
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div>
          <b>{contact?.name}</b>
          <button aria-label="返回作者寄语" title="返回作者寄语" onClick={() => preview.current?.close()}>
            <X size={18} />
          </button>
        </div>
        {contact && <img src={contact.src} alt={contact.name + '大图'} />}
      </dialog>
    </>
  )
}
