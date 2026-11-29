import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { assetUrl } from '../lib/media'
import { dayAccess, enrollmentCompleted, koDate, nextIncompleteDay, openEnrollment, won } from '../lib/rules'
import { useStore } from '../store'
import type { Product } from '../types'

function emphasize(text: string, phrase: string) {
  const index = text.indexOf(phrase)
  if (index < 0) return text
  return (
    <>
      {text.slice(0, index)}
      <em>{phrase}</em>
      {text.slice(index + phrase.length)}
    </>
  )
}

const reasons = [
  {
    n: '01',
    title: '몸의 신호를 읽는다',
    body: '통증, 피로, 긴장 같은 몸의 변화를 알아차리고 그 의미를 해석하는 힘을 기릅니다.',
  },
  {
    n: '02',
    title: '지금의 상태를 이해한다',
    body: '움직임, 컨디션, 회복 상태를 맥락 속에서 파악하고 나에게 맞는 선택을 합니다.',
  },
  {
    n: '03',
    title: '스스로 조절할 수 있다',
    body: '상황에 맞게 강도, 양, 휴식을 조절하며 지속할 수 있는 실천을 만들어 갑니다.',
  },
  {
    n: '04',
    title: '결국, 오래 이어진다',
    body: '일시적인 변화가 아니라, 스스로 관리하고 유지하는 생활로 이어집니다.',
  },
]

export function HomePage() {
  const { db, user, today, openAuth } = useStore()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const site = db.content.site
  const products = db.content.products.filter((product) => product.status !== 'draft')
  const sample = db.content.products.find((product) => product.id === 'p-breath') ?? products[0]
  const first = sample?.days[0]

  useEffect(() => {
    const target = params.get('to')
    if (!target) return
    document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' })
  }, [params])

  const task = user ? currentTask(db.enrollments, db.orders, db.content.products, user.id, today) : null
  const [category, setCategory] = useState('전체')
  const categories = ['전체', ...new Set(products.map((item) => item.category))]
  const shown = category === '전체' ? products : products.filter((item) => item.category === category)

  return (
    <main>
      <section className="stage">
        <div className="stage-panel">
          <div className="hero-copy">
            <p className="eyebrow">{site.heroEyebrow}</p>
            <h1>
              {site.heroTitle.split('\n').map((line, index, lines) => (
                <span key={line}>
                  {emphasize(line, '혼자일 필요는 없습니다')}
                  {index < lines.length - 1 && <br />}
                </span>
              ))}
            </h1>
            {site.heroLead && <p className="hero-lead">{emphasize(site.heroLead, '바디문해력')}</p>}
            <p className="lead">{site.heroSubtitle}</p>
            <div className="hero-actions">
              <button className="btn-lime" type="button" onClick={() => document.getElementById('challenges')?.scrollIntoView({ behavior: 'smooth' })}>
                운동 둘러보기
              </button>
              <button className="btn-ghost" type="button" onClick={() => document.getElementById('method')?.scrollIntoView({ behavior: 'smooth' })}>
                하루가 오는 방식
              </button>
            </div>
          </div>
          <div className="hero-art" aria-label="챌린지">
            {products.slice(0, 3).map((product, index) => {
              const slot = products.length === 1 ? 'is-only' : (['is-front', 'is-mid', 'is-back'][index] ?? 'is-back')
              const photo = assetUrl(product.imageUrl || '')
              return (
                <button
                  key={product.id}
                  className={`hero-card ${slot}`}
                  type="button"
                  onClick={() => navigate(`/c/${product.slug}`)}
                >
                  {photo
                    ? <img src={photo} alt="" />
                    : <div className="hero-fallback" style={{ background: product.accent }}>{product.emoji}</div>}
                  <span>
                    <small>{product.days.length}일 운동 · {product.category}</small>
                    <strong>{product.title}</strong>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {task && (
        <section className="wrap" style={{ paddingTop: 22 }}>
          <article className="callout">
            <strong>{task.headline}</strong>
            <p style={{ margin: '6px 0 12px' }}>{task.body}</p>
            <button className="btn-primary" type="button" onClick={() => navigate(task.href)}>{task.action}</button>
          </article>
        </section>
      )}

      <section className="section topic" id="why">
        <div className="wrap-wide">
          <p className="section-kicker">왜 바디문해력인가요</p>
          <h2 className="why-title">
            몸을 읽는 힘이,
            <br />
            <em>더 나은 변화의 시작이니까요.</em>
          </h2>
          <p className="sub why-intro">운동은 동작을 따라 하는 것만으로는 충분하지 않습니다. 내 몸의 신호를 읽고, 상황을 이해하고, 스스로 조절할 수 있는 힘이 필요합니다. 이것이 우리가 말하는 바디문해력입니다.</p>
          <div className="why-grid">
            {reasons.map((item) => (
              <article className="why-card" key={item.n}>
                <b>{item.n}</b>
                <h3>{item.title}</h3>
                <span>{item.body}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section topic" id="method">
        <MethodDemo
          productTitle={sample?.title ?? '오늘의 운동'}
          dayTitle={first?.title ?? '오늘의 운동'}
          movementName={first?.movements[0]?.name ?? '따라 하는 영상'}
          practice={first?.movements[0]?.practice ?? '영상 없이 같은 동작을 혼자 반복합니다.'}
        />
      </section>

      <section className="section topic" id="preview">
        <div className="wide" style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', alignItems: 'center' }}>
          <div>
            <p className="section-kicker">하루의 운동</p>
            <h2>한 번에 하나씩, 몸이 조금씩 바뀝니다.</h2>
            <p className="sub">시작하기를 누르면 오늘 동작의 이름이 열립니다. 아직 오지 않은 일차는 보이지 않아요.</p>
            {sample && (
              <button className="btn-primary" type="button" style={{ marginTop: 18 }} onClick={() => navigate(`/c/${sample.slug}`)}>
                이 운동 보기
              </button>
            )}
          </div>
          {first && (
            <div className="preview-box">
              <p className="eyebrow">{sample?.category} · 1일차</p>
              <h3 style={{ margin: '8px 0 0', fontSize: 28, letterSpacing: '-0.04em' }}>{first.title}</h3>
              <ol className="order">
                <li><span className="num">1</span><span>영상 · {first.movements[0]?.name}. 끝까지 봐야 다음으로 갑니다.</span></li>
                <li><span className="num">2</span><span>영상 아래의 짧은 동작 설명</span></li>
                <li><span className="num">3</span><span>영상 없이 직접 운동</span></li>
                <li><span className="num">4</span><span>제출. 마친 회차는 연습 바구니에 남습니다.</span></li>
              </ol>
            </div>
          )}
        </div>
      </section>

      <section className="section topic" id="challenges">
        <div className="wrap-wide">
          <p className="section-kicker">운동</p>
          <h2>지금 시작할 수 있는 운동</h2>
          <p className="sub">하루 하나의 동작으로 이어지는 챌린지입니다. 준비 중인 운동은 열리면 카카오톡으로 알려 드려요.</p>
          <div className="chips" role="tablist" aria-label="운동 분류">
            {categories.map((item) => (
              <button key={item} className={item === category ? 'chip on' : 'chip'} type="button" onClick={() => setCategory(item)}>
                {item}
              </button>
            ))}
          </div>
          <ChallengeCarousel key={category} products={shown} onOpen={(product) => navigate(`/c/${product.slug}`)} />
        </div>
      </section>

      <section className="section topic" id="faq">
        <div className="wrap">
          <p className="section-kicker">자주 묻는 질문</p>
          <h2>궁금한 점이 있으신가요?</h2>
          <div className="faq">
            {site.faqs.map((faq) => (
              <details key={faq.q}>
                <summary>{faq.q}</summary>
                <p className="muted">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="finale">
        <div className="finale-copy">
          <p className="finale-kicker">BODY LITERACY | 바디문해력</p>
          <h2>
            몸을 바꾸는 사람에서,
            <br />
            몸을 이해하는 사람으로.
          </h2>
          <div className="finale-lines">
            <p>하루 하나의 움직임,</p>
            <p>나를 알아가는 작은 실천부터 시작해 보세요.</p>
          </div>
        </div>
        <button className="btn-lime" type="button" onClick={() => (user ? navigate('/me') : openAuth('/me'))}>
          챌린지 시작하기
        </button>
      </section>
    </main>
  )
}

function MethodDemo({ productTitle, dayTitle, movementName, practice }: { productTitle: string; dayTitle: string; movementName: string; practice: string }) {
  const steps = [
    { n: '01', title: '시작일을 고릅니다', body: '구매한 날부터 7일 안에 1일차와 알림 시간을 정해요.' },
    { n: '02', title: '카톡으로 도착합니다', body: '정한 시간에 오늘 일차만 옵니다. 놓치면 그 운동부터 이어져요.' },
    { n: '03', title: '영상을 끝까지 봅니다', body: '오늘 동작을 영상으로 따라 봐요. 끝까지 봐야 다음으로 갑니다.' },
    { n: '04', title: '직접 따라 합니다', body: '영상 없이 혼자 해보고, 마친 회차는 언제든 다시 할 수 있어요.' },
  ]
  const [step, setStep] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReduced(media.matches)
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [])

  const hold = (index?: number) => {
    if (timer.current) window.clearInterval(timer.current)
    timer.current = null
    setPaused(true)
    if (index !== undefined) setStep(index)
  }

  useEffect(() => {
    if (paused || reduced) return
    timer.current = window.setInterval(() => setStep((current) => (current + 1) % steps.length), 5600)
    return () => {
      if (timer.current) window.clearInterval(timer.current)
      timer.current = null
    }
  }, [paused, reduced, steps.length])

  return (
    <div
      className="wide demo-layout"
      onPointerEnter={() => hold()}
      onPointerLeave={() => setPaused(false)}
    >
      <div>
        <p className="section-kicker">진행</p>
        <h2>운동은 이렇게 시작해요.</h2>
        <p className="sub">강의실에 쌓아 두지 않습니다. 오늘 할 동작만, 정한 시간에 카톡으로 도착합니다.</p>
        <div className="demo-steps" role="tablist" aria-label="진행 단계">
          {steps.map((item, index) => (
            <button
              key={item.n}
              className={index === step ? 'demo-step on' : 'demo-step'}
              type="button"
              role="tab"
              aria-selected={index === step}
              onPointerEnter={() => hold(index)}
              onClick={() => hold(index)}
            >
              <span>{item.n}</span>
              <strong>{item.title}</strong>
              <em>{item.body}</em>
            </button>
          ))}
        </div>
      </div>
      <div className="device" aria-live="polite" onPointerEnter={() => hold()}>
        <div className="device-screen">
          <div className="device-status" aria-hidden="true">
            <span>7:30</span>
            <i />
            <span className="device-glyphs"><b /><b /><b /><em /></span>
          </div>
          <div className="device-shot" key={step}>
          {step === 0 && (
            <div className="shot">
              <p className="shot-app">시작일</p>
              <h3>{productTitle}</h3>
              <p className="shot-help">구매일부터 7일 안에 고릅니다</p>
              <div className="shot-dates">
                <span>오늘</span>
                <span className="on">내일</span>
                <span>모레</span>
              </div>
              <p className="shot-help">알림 시간</p>
              <div className="shot-time">오전 7:30</div>
              <div className="shot-cta">이 날로 시작하기</div>
            </div>
          )}
          {step === 1 && (
            <div className="shot shot-chat">
              <header className="kakao-bar">
                <span className="kakao-back" aria-hidden="true" />
                <span className="kakao-avatar" aria-hidden="true">바</span>
                <strong>바디문해력</strong>
                <em>채널</em>
              </header>
              <div className="kakao-thread">
                <div className="kakao-row">
                  <span className="kakao-avatar" aria-hidden="true">바</span>
                  <div>
                    <p className="kakao-name">바디문해력</p>
                    <article className="alim">
                      <small>알림톡</small>
                      <strong>오늘의 운동이 도착했어요</strong>
                      <p>{productTitle}</p>
                      <p>오늘 일차가 열렸어요. 놓친 날이 있으면 그 운동부터 이어집니다.</p>
                      <span>오늘 시작하기</span>
                    </article>
                    <time>오전 7:30</time>
                  </div>
                </div>
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="shot">
              <p className="shot-app">1일차</p>
              <h3>{dayTitle}</h3>
              <p className="shot-help">영상 · {movementName}</p>
              <div className="shot-video"><span>▶</span>끝까지 보면 다음으로</div>
              <div className="shot-cta">다음</div>
            </div>
          )}
          {step === 3 && (
            <div className="shot">
              <p className="shot-app">직접 따라 하기</p>
              <h3>{movementName}</h3>
              <p className="shot-help">{practice}</p>
              <div className="shot-check">이 동작을 직접 해봤어요.</div>
              <p className="shot-help">마친 뒤에는 연습 바구니에서 다시 할 수 있어요.</p>
              <div className="shot-cta">다음</div>
            </div>
          )}
          </div>
          <div className="device-home" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

function ChallengeCarousel({ products, onOpen }: { products: Product[]; onOpen: (product: Product) => void }) {
  const windowRef = useRef<HTMLDivElement>(null)
  const indexRef = useRef(0)
  const [index, setIndex] = useState(0)
  const [instant, setInstant] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [metrics, setMetrics] = useState({ card: 320, gap: 18, perView: 1 })
  const count = products.length
  const drag = useRef({ x: 0, on: false })
  indexRef.current = index

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReduced(media.matches)
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [])

  useEffect(() => {
    const node = windowRef.current
    if (!node) return
    const measure = () => {
      const width = node.clientWidth
      const gap = 18
      const full = width >= 980 ? 3 : width >= 680 ? 2 : 1
      const peek = products.length > full ? 36 : 0
      const card = Math.max(240, (width - gap * Math.max(0, full - 1) - peek) / full)
      setMetrics({ card, gap, perView: full })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [products.length])

  useEffect(() => {
    if (count < 2 || index < count) return
    const timer = window.setTimeout(() => {
      setInstant(true)
      setIndex(0)
    }, 560)
    return () => window.clearTimeout(timer)
  }, [index, count])

  useEffect(() => {
    if (!instant) return
    const frame = window.requestAnimationFrame(() => setInstant(false))
    return () => window.cancelAnimationFrame(frame)
  }, [instant, index])

  useEffect(() => {
    if (paused || reduced || count < 2) return
    const timer = window.setInterval(() => {
      setInstant(false)
      setIndex((current) => (current >= count ? 0 : current + 1))
    }, 4200)
    return () => window.clearInterval(timer)
  }, [paused, reduced, count])

  function next() {
    if (count < 2) return
    const current = indexRef.current
    if (current >= count) {
      setInstant(true)
      setIndex(0)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setInstant(false)
          setIndex(1)
        })
      })
      return
    }
    setInstant(false)
    setIndex(current + 1)
  }

  function prev() {
    if (count < 2) return
    if (indexRef.current <= 0) {
      setInstant(true)
      setIndex(count)
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setInstant(false)
          setIndex(count - 1)
        })
      })
      return
    }
    setInstant(false)
    setIndex(indexRef.current - 1)
  }

  const slides = count > 1 ? [...products, ...products.slice(0, metrics.perView)] : products

  return (
    <div
      className="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false)
      }}
    >
      {count > 1 && (
        <button className="carousel-arrow prev" type="button" aria-label="이전 챌린지" onClick={prev}>
          <Chevron />
        </button>
      )}
      <div
        className="carousel-window"
        ref={windowRef}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('button')) return
          drag.current = { x: event.clientX, on: true }
        }}
        onPointerUp={(event) => {
          if (!drag.current.on) return
          const delta = event.clientX - drag.current.x
          drag.current.on = false
          if (delta > 48) prev()
          else if (delta < -48) next()
        }}
        onPointerCancel={() => { drag.current.on = false }}
      >
        <div
          className={instant || reduced ? 'carousel-track is-instant' : 'carousel-track'}
          style={{
            gap: metrics.gap,
            transform: `translate3d(-${index * (metrics.card + metrics.gap)}px, 0, 0)`,
          }}
        >
          {slides.map((product, slideIndex) => (
            <CourseCard key={`${product.id}-${slideIndex}`} product={product} width={metrics.card} hidden={slideIndex >= count} onOpen={() => onOpen(product)} />
          ))}
        </div>
      </div>
      {count > 1 && (
        <button className="carousel-arrow next" type="button" aria-label="다음 챌린지" onClick={next}>
          <Chevron right />
        </button>
      )}
    </div>
  )
}

function CourseCard({ product, width, hidden = false, onOpen }: { product: Product; width: number; hidden?: boolean; onOpen: () => void }) {
  const coming = product.status === 'coming_soon'
  const discount = product.compareAt && product.compareAt > product.price ? product.compareAt - product.price : 0
  const photo = assetUrl(product.imageUrl || '')
  return (
    <article className={coming ? 'course-card is-soon' : 'course-card'} aria-hidden={hidden || undefined} style={{ width, ['--accent' as string]: product.accent }}>
      <div className="course-photo">
        {photo ? <img src={photo} alt="" /> : <div className="fallback">{product.emoji}</div>}
        <span className="course-badge">{product.days.length}일 운동</span>
        {coming && <span className="course-soon"><i />준비중</span>}
        <div className="course-caption">
          <small>{product.category}</small>
          <p>{product.quote}</p>
        </div>
      </div>
      <div className="course-body">
        <p className="course-cat">{product.category}</p>
        <h3>{product.title}</h3>
        <p className="desc">{product.subtitle}</p>
        <div className="course-tags">
          {product.tags.map((tag) => <span key={tag}>{tag}</span>)}
        </div>
        {!coming && (
          <div className="course-price">
            {discount > 0 && <span className="discount-pill">{discount.toLocaleString('ko-KR')}원 할인</span>}
            {discount > 0 && <s>정가 {won(product.compareAt || 0)}</s>}
            <strong>{won(product.price)}</strong>
          </div>
        )}
        <button className="btn-primary" type="button" tabIndex={hidden ? -1 : 0} onClick={onOpen}>
          {coming ? '사전 신청하기' : '이 운동 시작하기'}
        </button>
        <p className="course-note">{coming ? '열리면 카카오톡으로 알려 드려요.' : `${product.days.length}일 운동 · 자동 결제 없어요`}</p>
      </div>
    </article>
  )
}

function Chevron({ right = false }: { right?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden style={{ transform: right ? 'scaleX(-1)' : undefined }}>
      <path d="M11.2 3.6 6 8.8l5.2 5.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function currentTask(
  enrollments: { id: string; userId: string; productId: string; orderId: string; startDate: string | null; startDeadline: string; completed: Record<string, string>; purchasedOn: string; notifyTime: string; createdAt: string }[],
  orders: { id: string; status: 'paid' | 'refunded' }[],
  products: Product[],
  userId: string,
  today: string,
) {
  for (const enrollment of enrollments) {
    if (enrollment.userId !== userId) continue
    const product = products.find((item) => item.id === enrollment.productId)
    const order = orders.find((item) => item.id === enrollment.orderId)
    if (!product || !order || order.status !== 'paid') continue
    const phase = openEnrollment(enrollment, product.days.length, today, order.status)
    if (phase === 'needs-start') {
      return {
        headline: `${product.title}의 시작일이 필요해요`,
        body: `${koDate(enrollment.startDeadline)}까지 1일차를 고를 수 있어요.`,
        href: `/start/${enrollment.id}`,
        action: '시작일 정하기',
      }
    }
    const map = enrollmentCompleted(enrollment)
    const next = nextIncompleteDay(map, product.days.length)
    if (next == null) continue
    const access = dayAccess({ startDate: enrollment.startDate, completed: map, duration: product.days.length, today }, next)
    if (access === 'ready') {
      const late = next > 1 && Boolean(map[next - 1]) && today > addSafe(map[next - 1] as string)
      return {
        headline: late ? `놓친 ${next}일차를 이어서 할 수 있어요` : `${next}일차가 준비됐어요`,
        body: '동작 이름은 시작하기를 누른 뒤에 열려요.',
        href: `/play/${enrollment.id}/${next}`,
        action: '오늘 시작하기',
      }
    }
    if (access === 'waiting' && enrollment.startDate) {
      return {
        headline: '오늘은 여기까지예요',
        body: '다음 일차는 내일 알림 시각에 열립니다. 마친 날은 연습할 수 있어요.',
        href: `/basket/${enrollment.id}`,
        action: '연습 바구니',
      }
    }
  }
  return null
}

function addSafe(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
}
