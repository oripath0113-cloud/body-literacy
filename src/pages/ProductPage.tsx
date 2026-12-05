import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { assetUrl } from '../lib/media'
import { feedbackFee, won } from '../lib/rules'
import { useStore } from '../store'
import type { Faq, Product } from '../types'

export function ProductPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { db, user, openAuth, addLead } = useStore()
  const product = db.content.products.find((item) => item.slug === slug)
  const [name, setName] = useState(user?.name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [privacy, setPrivacy] = useState(false)
  const [advertising, setAdvertising] = useState(false)
  const [message, setMessage] = useState('')
  const [feedback, setFeedback] = useState(false)

  useEffect(() => {
    setFeedback(false)
  }, [slug])

  if (!product || product.status === 'draft') {
    return (
      <main className="wrap page">
        <h1>판매 중인 챌린지가 아니에요.</h1>
        <button className="btn-line" type="button" onClick={() => navigate('/')}>홈으로</button>
      </main>
    )
  }

  const coming = product.status === 'coming_soon'
  const total = product.price + (feedback ? feedbackFee : 0)
  const next = `/checkout/${product.slug}${feedback ? '?feedback=1' : ''}`
  const start = () => {
    if (!user) {
      openAuth(next)
      return
    }
    navigate(next)
  }

  if (product.slug === 'breath-14' && !coming) {
    return (
      <BreathSale
        product={product}
        faqs={db.content.site.faqs}
        feedback={feedback}
        total={total}
        onFeedback={setFeedback}
        onStart={start}
        onBack={() => navigate('/')}
      />
    )
  }

  return (
    <main className="wide page product-page">
      <button className="back" type="button" onClick={() => navigate('/')}>← 운동 목록</button>
      <div className="product-layout">
        {product.imageUrl
          ? <img className="hero-photo" src={assetUrl(product.imageUrl)} alt="" />
          : <div className="cover" style={{ background: product.accent }}>{product.emoji}</div>}
        <div className="product-copy">
          <span className="pill">{product.days.length}일 · {product.category}</span>
          <h1>{product.title}</h1>
          <p className="product-sub">{product.subtitle}</p>
          <p className="product-desc">{product.description}</p>
          <div className="product-offer">
            <div className="price">
              {product.compareAt && product.compareAt > product.price && <s>{won(product.compareAt)}</s>}
              <strong>{won(product.price)}</strong>
            </div>
            <span className="product-once">자동 결제 없음</span>
            {!coming && (
              <button
                className="btn-primary"
                type="button"
                onClick={() => {
                  if (!user) {
                    openAuth(`/checkout/${product.slug}`)
                    return
                  }
                  navigate(`/checkout/${product.slug}`)
                }}
              >
                {user ? '구매하고 시작일 정하기' : '카카오로 로그인하고 구매하기'}
              </button>
            )}
          </div>
        </div>
      </div>

      <section className="product-days">
        <header>
          <h2>이 운동의 일차</h2>
          <p>영상과 따라 하기는 해당 일차가 열린 뒤에만 볼 수 있어요.</p>
        </header>
        <ol className="day-list">
          {product.days.map((day) => (
            <li key={day.day}>
              <span className="num">{day.day}</span>
              <div>
                <strong>{day.title}</strong>
                <p>{day.summary}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {coming && (
        <form
          className="panel product-wait"
          onSubmit={(event) => {
            event.preventDefault()
            const result = addLead({
              name,
              phone,
              email,
              productId: product.id,
              category: product.category,
              privacy,
              advertising,
            })
            setMessage(result.ok ? '신청해 두었어요. 열리면 이 번호로 안내해요.' : result.error)
          }}
        >
          <h2>열리면 알려 주세요</h2>
          <p className="product-desc">개인정보 수집은 필수예요. 광고 수신은 동의하지 않아도 신청할 수 있어요.</p>
          <label className="field"><span>이름</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>휴대전화</span><input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label className="field"><span>이메일 (선택)</span><input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="check"><input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} /><span>[필수] 개인정보 수집 및 이용에 동의합니다.</span></label>
          <label className="check"><input type="checkbox" checked={advertising} onChange={(event) => setAdvertising(event.target.checked)} /><span>[선택] 광고성 정보 수신에 동의합니다. 동의하지 않아도 신청할 수 있어요.</span></label>
          {message && <p className={message.includes('신청해') ? 'ok' : 'error'}>{message}</p>}
          <button className="btn-primary full" type="submit">사전 신청하기</button>
        </form>
      )}
    </main>
  )
}

const nowLines = [
  '같은 문장을 다시 읽어요',
  '어깨가 귀 쪽으로 올라가 있어요',
  '막히면 그 문제를 넘겨요',
]
const laterLines = [
  '숨 한 번으로 다시 돌아와요',
  '배까지 채우는 숨으로 등이 펴져요',
  '막히면 그날 숨부터 다시 앉아요',
]

const saleSteps: Array<{
  n: string
  title: [string, string]
  tag: string
  scene?: string
  blocks: Array<Array<{ text: string; strong?: boolean }>>
}> = [
  {
    n: '01',
    title: ['숨이 얕아진 걸', '알아차리는 힘'],
    tag: '알아차리기',
    scene: '밤 10시 40분, 독서실',
    blocks: [
      [
        { text: '같은 문제를 세 번째 읽고 있어요.' },
        { text: '어깨는 귀 가까이 올라가 있고,' },
        { text: '숨은 반쯤 멈춰 있어요.' },
        { text: '본인은 모르는 채로요.', strong: true },
      ],
      [
        { text: '대부분 여기서 "오늘 컨디션이 별로네" 하고' },
        { text: '책을 덮어요.' },
      ],
    ],
  },
  {
    n: '02',
    title: ['끊긴 자리로', '다시 돌아오는 힘'],
    tag: '돌아오기',
    blocks: [
      [
        { text: '집중이 끊기는 건 누구나 그래요.' },
        { text: '차이는 돌아오는 데 걸리는 시간이에요.' },
      ],
      [
        { text: '누구는 숨 한 번 고르고 다시 문제로 가요.' },
        { text: '누구는 휴대폰을 집어 들고,' },
        { text: '정신 차리면 30분이 지나 있어요.', strong: true },
      ],
    ],
  },
  {
    n: '03',
    title: ['떨릴 때', '가라앉히는 힘'],
    tag: '가라앉히기',
    blocks: [
      [
        { text: '시험 시작 종이 울리기 직전,' },
        { text: '발표 차례가 오기 직전.' },
        { text: '아는 것도 머릿속에서' },
        { text: '하얗게 지워지는 순간이 있어요.' },
      ],
      [
        { text: '이때 꺼내 쓸 숨이 하나 있는 사람은' },
        { text: '다르게 버텨요.' },
      ],
    ],
  },
]

function firstLine(summary: string) {
  const cut = summary.split('. ')[0] ?? summary
  return cut.endsWith('.') || cut.endsWith('요') ? cut : `${cut}.`
}

function BreathSale({
  product,
  faqs,
  feedback,
  total,
  onFeedback,
  onStart,
  onBack,
}: {
  product: Product
  faqs: Faq[]
  feedback: boolean
  total: number
  onFeedback: (value: boolean) => void
  onStart: () => void
  onBack: () => void
}) {
  const photo = product.imageUrl ? assetUrl(product.imageUrl) : ''
  const weeks = product.days.reduce<Array<{ section: string; days: Product['days'] }>>((groups, day) => {
    const section = day.section || ''
    const last = groups[groups.length - 1]
    if (!last || last.section !== section) groups.push({ section, days: [day] })
    else last.days.push(day)
    return groups
  }, [])

  return (
    <main className="sale">
      <section className="sale-hero" style={photo ? { backgroundImage: `url(${photo})` } : undefined}>
        <button className="sale-back" type="button" onClick={onBack}>← 운동 목록</button>
        <div className="sale-hero-copy">
          <span className="pill">{product.days.length}일 호흡</span>
          <h1>
            <span>숨이 얕아지면,</span>
            <span>문장도 시선도 끊겨요.</span>
          </h1>
          <p>{product.subtitle}</p>
        </div>
      </section>

      <section className="sale-col sale-lead">
        <h2>집중이 안 될 때,<br />우리는 보통 무엇부터 고칠까요?</h2>
        <p>대부분 커피를 한 잔 더 마시거나,<br />휴대폰을 잠가 두거나,<br />아예 자리를 옮기곤 해요.</p>
        <p>집중은 결국 의지 문제라고<br />배워 왔으니까요.</p>
        <p>그런데 집중이 끊기는 순간을 가만히 보면,</p>
        <p>머리보다 몸이,<br />그중에서도 숨이 가장 먼저<br />무너진다는 사실.</p>
        <p>숨이 얕아지기 시작하고,<br />어깨는 점점 올라가고,<br />그러면 결국 글자도 흐려져요.</p>
        <p>이 순서를 알고 나면,<br />무엇부터 고쳐야 할지 눈에 보여요.</p>
        <p>그래서 바디문해력은 집중을 붙잡는 힘을<br />세 가지로 나눠서 봐요.</p>
      </section>

      <section className="sale-col sale-steps">
        {saleSteps.map((step) => (
          <article key={step.n}>
            <small>{step.n}</small>
            <h3>
              <span>{step.title[0]}</span>
              <span>{step.title[1]} <em>{step.tag}</em></span>
            </h3>
            <div className="sale-step-card">
              {step.scene && <p className="sale-step-scene">{step.scene}</p>}
              {step.blocks.map((block) => (
                <div key={block[0].text} className="sale-step-block">
                  {block.map((line) => (
                    line.strong ? <strong key={line.text}>{line.text}</strong> : <span key={line.text}>{line.text}</span>
                  ))}
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="sale-col sale-arrive">
        <div className="sale-phone-panel">
          <p className="sale-phone-note">정해 둔 시간이 되면, 이렇게 먼저 와요</p>
          <div className="device sale-device" aria-hidden="true">
            <div className="device-screen">
              <div className="device-status">
                <span>9:00</span>
                <i />
                <span className="device-glyphs"><b /><b /><b /><em /></span>
              </div>
              <div className="shot shot-chat">
                <header className="kakao-bar">
                  <span className="kakao-back" />
                  <span className="kakao-avatar">바</span>
                  <strong>바디문해력</strong>
                  <em>채널</em>
                </header>
                <div className="kakao-thread sale-thread">
                  <div className="kakao-row sale-row-old">
                    <span className="kakao-avatar">바</span>
                    <div>
                      <article className="sale-bubble">
                        <div className="sale-bubble-body">
                          <p>오늘은 3일차 호흡이에요.</p>
                        </div>
                        <span>오늘 호흡 열기</span>
                      </article>
                      <time>오후 9:00</time>
                    </div>
                  </div>
                  <p className="sale-chat-date">2026년 12월 5일 토요일</p>
                  <div className="kakao-row">
                    <span className="kakao-avatar">바</span>
                    <div>
                      <p className="kakao-name">바디문해력</p>
                      <article className="sale-bubble is-today">
                        <b>알림톡 도착</b>
                        <div className="sale-bubble-body">
                          <strong>[바디문해력] 오늘의 호흡</strong>
                          <p>오늘은 4일차 호흡이에요.</p>
                          <p>앉은 자리 그대로, 5분이면 끝나요.</p>
                          <p>영상 켜고 숨부터 같이 골라 봐요.</p>
                          <ul>
                            <li>진행: 4 / 14일차</li>
                            <li>소요 시간: 약 5분</li>
                          </ul>
                        </div>
                        <span>오늘 호흡 열기</span>
                      </article>
                      <time>오후 9:00</time>
                    </div>
                  </div>
                </div>
              </div>
              <div className="device-home" />
            </div>
          </div>
        </div>
      </section>

      <section className="sale-col">
        <ul className="sale-points">
          {[
            '매일 정해 둔 시간에 카톡으로 먼저 와요',
            '링크 하나로 열려요. 앱 설치는 없어요',
            '5분 따라 하고, 몸이 어땠는지 한 줄 남겨요',
            '끝낸 날은 연습 바구니에 모여요',
          ].map((point) => <li key={point}>{point}</li>)}
        </ul>
      </section>

      <section className="sale-col sale-promise">
        <p>한 문장으로 말하면</p>
        <h2>14일 뒤엔 집중이 끊겨도,<br />숨 한 번 쉬고 다시 돌아올 수 있어요.</h2>
        <div className="sale-promise-tags">
          <span>알아차리기</span>
          <span>돌아오기</span>
          <span>가라앉히기</span>
        </div>
      </section>

      <section className="sale-col sale-after">
        <h2>14일 뒤,<br />막혔을 때 하는 일이 바뀌어요</h2>
        <p>지금</p>
        <ul>
          {nowLines.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <p>14일 뒤</p>
        <ul className="is-after">
          {laterLines.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      <section className="sale-col sale-days">
        <h2>하루에 하나씩, 이렇게 쌓여요</h2>
        <p className="sale-days-sub">숨은 그날 몸에 남는 연습이 돼요.</p>
        {weeks.map((week) => (
          <div key={week.section} className="sale-week">
            <p>{week.section}</p>
            {week.days.map((day) => (
              <div key={day.day} className="sale-day-row">
                <small>Day {day.day}</small>
                <strong>{day.title}</strong>
                <span>{firstLine(day.summary)}</span>
              </div>
            ))}
          </div>
        ))}
      </section>

      <section className="sale-col sale-buy">
        <div className="sale-price-line">
          <div>
            <strong>14일 호흡</strong>
            <p>한 번 결제, 자동 결제 없음</p>
          </div>
          <div className="price">
            {product.compareAt && product.compareAt > product.price && <s>{won(product.compareAt)}</s>}
            <strong>{won(total)}</strong>
          </div>
        </div>
        <label className="feedback-option">
          <input type="checkbox" checked={feedback} onChange={(event) => onFeedback(event.target.checked)} />
          <span>
            <strong>피드백 옵션 더하기</strong>
            <small>남긴 인증을 직접 보고 짚어 드려요.</small>
          </span>
          <em>+ {won(feedbackFee)}</em>
        </label>
        <h2>자주 묻는 질문</h2>
        <div className="faq">
          {faqs.slice(0, 4).map((faq) => (
            <details key={faq.q}>
              <summary>{faq.q}</summary>
              <p>{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="sale-bar">
        <div>
          <strong>한 번 결제</strong>
          <span>자동 결제 없음</span>
        </div>
        <button className="btn-primary" type="button" onClick={onStart}>
          카카오로 시작하기
          <b>{won(total)}</b>
        </button>
      </div>
    </main>
  )
}
