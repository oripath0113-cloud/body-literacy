import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { assetUrl } from '../lib/media'
import { dayAccess, enrollmentCompleted, koDate, nextIncompleteDay, openEnrollment, won } from '../lib/rules'
import { useStore } from '../store'
import type { Product } from '../types'

function emphasize(text: string, phrase: string | string[]) {
  const phrases = Array.isArray(phrase) ? phrase : [phrase]
  const ranges = phrases
    .map((item) => {
      const start = text.indexOf(item)
      return start < 0 ? null : { start, end: start + item.length }
    })
    .filter((item): item is { start: number; end: number } => item != null)
    .sort((a, b) => a.start - b.start)
  if (ranges.length === 0) return text
  const nodes = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start < cursor) continue
    if (range.start > cursor) nodes.push(text.slice(cursor, range.start))
    nodes.push(<em key={range.start}>{text.slice(range.start, range.end)}</em>)
    cursor = range.end
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return <>{nodes}</>
}

function renderLead(text: string) {
  const normalized = text.includes('\n') ? text : text.replace('그 고비를', '\n그 고비를')
  return normalized.split('\n').map((line) => (
    <span key={line}>
      {emphasize(line, ['안 해도 아무 일 없으니까', '매일 카톡'])}
    </span>
  ))
}

const fortnight: { week?: string; day: string; state: 'done' | 'missed' | 'today' | 'later' | 'finish' | 'gap'; feedback?: boolean }[] = [
  { week: '월', day: '1일차', state: 'done' },
  { week: '화', day: '2일차', state: 'done' },
  { week: '수', day: '3일차', state: 'done' },
  { week: '목', day: '4일차', state: 'missed' },
  { week: '금', day: '4일차', state: 'done' },
  { week: '토', day: '5일차', state: 'done' },
  { week: '일', day: '6일차', state: 'done' },
  { week: '월', day: '7일차', state: 'done', feedback: true },
  { week: '화', day: '8일차', state: 'done' },
  { week: '수', day: '9일차', state: 'today' },
  { week: '목', day: '10일차', state: 'later' },
  { week: '금', day: '11일차', state: 'later' },
  { week: '토', day: '12일차', state: 'later' },
  { day: '···', state: 'gap' },
  { day: '마지막 날', state: 'finish', feedback: true },
]

const savedVideos = [
  { title: '하루 10분 전신 스트레칭', time: '12:40', saved: '3주 전 저장' },
  { title: '초보 홈트 루틴 1주차', time: '20:15', saved: '2달 전 저장' },
  { title: '거북목 교정 따라 하기', time: '15:02', saved: '5달 전 저장' },
]

type CompareMark = 'good' | 'bad' | 'mid'

const compares: {
  name: string
  scene: 'watch' | 'gym' | 'kakao'
  quote: string
  ours?: boolean
  rows: { label: string; value: string; mark: CompareMark }[]
}[] = [
  {
    name: '유튜브 혼자',
    scene: 'watch',
    quote: '운동 영상 틀어 놓고\n누워서 봐요.',
    rows: [
      { label: '돈은?', value: '무료예요', mark: 'good' },
      { label: '언제, 어디서?', value: '아무 때나 돼요', mark: 'good' },
      { label: '오늘 뭐 하지?', value: '고르다 지쳐요', mark: 'bad' },
      { label: '하루 빼먹으면?', value: '아무도 몰라요', mark: 'bad' },
      { label: '자세는 맞나?', value: '거울 보고 감으로요', mark: 'bad' },
    ],
  },
  {
    name: '헬스장',
    scene: 'gym',
    quote: '이번 달도 헬스장에\n기부만 했어요.',
    rows: [
      { label: '돈은?', value: '매달 나가요, PT는 따로요', mark: 'bad' },
      { label: '언제, 어디서?', value: '가야 시작돼요', mark: 'bad' },
      { label: '오늘 뭐 하지?', value: '기구 앞에서 서성여요', mark: 'bad' },
      { label: '하루 빼먹으면?', value: '회비만 나가요', mark: 'bad' },
      { label: '자세는 맞나?', value: 'PT 받는 날만요', mark: 'mid' },
    ],
  },
  {
    name: '바디문해력',
    scene: 'kakao',
    quote: '매일 "오늘은 이거 하자"\n카톡 보내 주는 친구가 생겼어요.',
    ours: true,
    rows: [
      { label: '돈은?', value: '한 번 내면 끝이에요', mark: 'good' },
      { label: '언제, 어디서?', value: '내가 정한 시간에 와요', mark: 'good' },
      { label: '오늘 뭐 하지?', value: '오늘 거 보내 줘요', mark: 'good' },
      { label: '하루 빼먹으면?', value: '그날 거부터 다시 와요', mark: 'good' },
      { label: '자세는 맞나?', value: '인증 보면 답해 줘요', mark: 'good' },
    ],
  },
]

function CompareScene({ scene }: { scene: 'watch' | 'gym' | 'kakao' }) {
  if (scene === 'watch') {
    return (
      <div className="compare-scene">
        <p className="watch-head"><span>나중에 볼 영상</span> <strong>37</strong></p>
        <ul className="watch-list">
          {savedVideos.map((video) => (
            <li key={video.title}>
              <span className="watch-thumb" data-time={video.time} />
              <span className="watch-copy">
                <strong>{video.title}</strong>
                <span>{video.saved}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  if (scene === 'gym') {
    const attended = new Set([3, 12])
    return (
      <div className="compare-scene">
        <div className="gym-head">
          <p>11월 출석 <strong>2회</strong></p>
          <span>다음 결제 D-3</span>
        </div>
        <div className="gym-cal">
          {Array.from({ length: 28 }, (_, index) => {
            const day = index + 1
            return <span className={attended.has(day) ? 'is-on' : undefined} key={day}>{day}</span>
          })}
        </div>
      </div>
    )
  }
  return (
    <div className="compare-scene is-plain">
      <div className="kakao-card">
        <p className="kakao-bar">알림톡 · 오전 7:30</p>
        <div className="kakao-body">
          <div>
            <strong>오늘은 이거 하자 👍</strong>
            <span>9일차가 열렸어요.</span>
          </div>
          <em>오늘 시작하기</em>
        </div>
      </div>
      <div className="kakao-note">
        <small>내 기록 · 어제 인증에 달린 피드백</small>
        <strong>오늘은 반동 없이 천천히 해 봐요.</strong>
      </div>
    </div>
  )
}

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
                  {emphasize(line, '작심삼일')}
                  {index < lines.length - 1 && <br />}
                </span>
              ))}
            </h1>
            <p className="lead">{renderLead(site.heroSubtitle)}</p>
            <div className="hero-actions">
              <button className="btn-lime" type="button" onClick={() => document.getElementById('challenges')?.scrollIntoView({ behavior: 'smooth' })}>
                나에게 필요한 운동 고르기
              </button>
              <button className="btn-ghost" type="button" onClick={() => document.getElementById('method')?.scrollIntoView({ behavior: 'smooth' })}>
                진행방식 보기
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
          <p className="why-kicker">혼자 해 본 사람은 알아요</p>
          <h2 className="why-title">
            의지만으로는
            <br />
            <em>사흘을 넘기기 어려워요.</em>
          </h2>
          <p className="sub why-intro">
            보다가 멈추는 유튜브, 가는 것부터가 운동인 헬스장. 둘 다 결국 내 의지가 있어야 시작돼요.
            <br />
            바디문해력은 의지가 없는 날에도 시작돼요.
          </p>
          <div className="compare-grid">
            {compares.map((item) => (
              <article className={item.ours ? 'compare-card is-ours' : 'compare-card'} key={item.name}>
                <p className="compare-name">{item.name}</p>
                <CompareScene scene={item.scene} />
                <h3>
                  {item.quote.split('\n').map((line, index, lines) => (
                    <span key={line}>
                      {emphasize(line, '"오늘은 이거 하자"')}
                      {index < lines.length - 1 && <br />}
                    </span>
                  ))}
                </h3>
                <dl>
                  {item.rows.map((row) => (
                    <div className="compare-row" key={row.label}>
                      <dt>{row.label}</dt>
                      <dd className={`is-${row.mark}`}>
                        <i className="compare-mark" aria-hidden="true">{row.mark === 'good' ? '✓' : row.mark === 'bad' ? '×' : '△'}</i>
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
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

      <section className="section topic fortnight-section" id="preview">
        <div className="wrap fortnight-wrap">
          <p className="why-kicker">미리보기</p>
          <h2 className="fortnight-title">
            마지막 날엔,
            <br />
            <em>영상 없이도 할 수 있어요.</em>
          </h2>
          <p className="fortnight-lead">빠진 날도 그날부터 다시 이어지고, 마친 날은 전부 내 운동으로 남아요.</p>
          <div className="fortnight-scroll">
            <div className="fortnight">
              {fortnight.map((item, index) => (
                <article className={`fortnight-day is-${item.state}`} key={`${item.day}-${index}`}>
                  {item.state === 'gap' ? (
                    <strong className="fortnight-gap">{item.day}</strong>
                  ) : (
                    <>
                      {item.week && <span className="fortnight-week">{item.week}</span>}
                      <strong>{item.day}</strong>
                      {item.state === 'done' && <span className="fortnight-status">✓ 완료</span>}
                      {item.state === 'missed' && (
                        <span className="fortnight-status">
                          놓침
                          <br />
                          다음 날 다시
                        </span>
                      )}
                      {item.state === 'today' && <span className="fortnight-status">오늘 7:30</span>}
                      {item.state === 'finish' && <span className="fortnight-status">완주</span>}
                      {item.feedback && <span className="fortnight-feedback">피드백</span>}
                    </>
                  )}
                </article>
              ))}
            </div>
          </div>
          <ul className="fortnight-legend">
            <li><i className="is-done" />마친 날</li>
            <li><i className="is-feedback" />피드백 받은 날</li>
            <li><i className="is-missed" />놓쳐서 다음 날 다시 온 날</li>
          </ul>
          <p className="fortnight-note">피드백은 신청하신 분에 한해 적용돼요.</p>
          <button className="fortnight-cta" type="button" onClick={() => document.getElementById('challenges')?.scrollIntoView({ behavior: 'smooth' })}>
            나에게 필요한 운동 고르기
          </button>
        </div>
      </section>

      <section className="section topic" id="challenges">
        <div className="wrap-wide">
          <p className="section-kicker">운동</p>
          <h2>요즘 어디가 제일 불편해요?</h2>
          <p className="sub">불편한 곳부터 골라요. 준비 중인 운동은 열리면 카톡으로 알려 드려요.</p>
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
    { n: '01', title: '"오늘은 그냥 넘길까?"', body: '그 생각이 들 때쯤 카톡이 먼저 와요. 운동을 안 하고 넘어가면 한 번 더 연락이 와요. 그렇게 자연스럽게 습관이 돼요.' },
    { n: '02', title: '"얼마나 해야 되지?"', body: '동작, 횟수, 세트까지 다 정해서 와요. 나는 그냥 하기만 하면 돼요.' },
    { n: '03', title: '"혼자 하면 헷갈리는데?"', body: '영상 한 번 보고, 화면 끄고 혼자 해 봐요. 남긴 인증엔 직접 답이 달려요. 그렇게 해 본 동작은 따라 한 게 아니라 내 것이 돼요.' },
    { n: '04', title: '"끝나면 또 뭐 하지?"', body: '해 본 동작은 연습 바구니에 남아요. 프로그램이 끝나도 꺼내 할 운동이 내 손에 있어요.' },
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
                      <p>그냥 넘길까 싶을 때, 카톡이 먼저 와요.</p>
                      <span>오늘 운동하기</span>
                    </article>
                    <time>오전 7:30</time>
                  </div>
                </div>
              </div>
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
                      <strong>오늘은 이만큼이에요</strong>
                      <p>{movementName}</p>
                      <p>동작, 횟수, 세트까지 정해 뒀어요. 그냥 하면 돼요.</p>
                      <span>오늘 운동하기</span>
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
              <div className="shot-video"><span>▶</span>한 번 보고, 화면을 끄고 혼자</div>
              <div className="shot-check">인증을 남겼어요.</div>
              <div className="shot-cta">직접 답이 달려요</div>
            </div>
          )}
          {step === 3 && (
            <div className="shot">
              <p className="shot-app">연습 바구니</p>
              <h3>{movementName}</h3>
              <p className="shot-help">{practice}</p>
              <div className="shot-check">해 본 동작이 여기에 남아요.</div>
              <p className="shot-help">프로그램이 끝나도 꺼내 할 수 있어요.</p>
              <div className="shot-cta">다시 해 보기</div>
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
    <article
      className={coming ? 'course-card is-soon' : 'course-card'}
      aria-hidden={hidden || undefined}
      style={{ width, ['--accent' as string]: product.accent }}
      onClick={coming ? undefined : onOpen}
      onKeyDown={(event) => {
        if (coming || event.key !== 'Enter') return
        onOpen()
      }}
      tabIndex={coming || hidden ? -1 : 0}
      role={coming ? undefined : 'link'}
    >
      <div className="course-photo">
        {photo ? <img src={photo} alt="" /> : <div className="fallback">{product.emoji}</div>}
        <span className="course-badge">{product.days.length}일 운동</span>
        {coming && <span className="course-soon"><i />준비중</span>}
        <div className="course-caption">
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
        {coming && (
          <button className="btn-line course-alert" type="button" tabIndex={hidden ? -1 : 0} onClick={onOpen}>
            열리면 알림 받기
          </button>
        )}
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
