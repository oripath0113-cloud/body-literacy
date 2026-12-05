import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, apiReady, type Health } from '../lib/api'
import {
  addDays,
  canEditStart,
  dayAccess,
  enrollmentCompleted,
  feedbackFee,
  formatPhone,
  koDate,
  nextIncompleteDay,
  openEnrollment,
  startChoices,
  won,
} from '../lib/rules'
import { useStore } from '../store'
import type { Enrollment, Order, Product } from '../types'

const TIMES = Array.from({ length: 33 }, (_, index) => {
  const minutes = 6 * 60 + index * 30
  const h = String(Math.floor(minutes / 60)).padStart(2, '0')
  const m = String(minutes % 60).padStart(2, '0')
  return `${h}:${m}`
})

export function CheckoutPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { db, user, today, openAuth, quoteCoupon, purchase, adoptPurchase } = useStore()
  const [params] = useSearchParams()
  const feedback = params.get('feedback') === '1'
  const product = db.content.products.find((item) => item.slug === slug && item.status === 'published')
  const next = `/checkout/${slug}${feedback ? '?feedback=1' : ''}`
  const [code, setCode] = useState('')
  const [quote, setQuote] = useState<{ discount: number; finalPrice: number } | null>(null)
  const [error, setError] = useState('')
  const [live, setLive] = useState<Health | null>(null)
  const [ready, setReady] = useState(false)
  const [paying, setPaying] = useState(false)
  const asked = useRef(false)

  useEffect(() => {
    if (!user && product && !asked.current) {
      asked.current = true
      openAuth(next)
    }
  }, [user, product, openAuth, next])

  useEffect(() => {
    let gone = false
    void apiReady().then((health) => {
      if (gone) return
      setLive(health)
      setReady(true)
    })
    return () => {
      gone = true
    }
  }, [])

  if (!product) return <main className="wrap page"><h1>구매할 수 없는 챌린지예요.</h1></main>
  if (!user) {
    return (
      <main className="wrap page">
        <h1 className="serif">로그인이 필요해요</h1>
        <button className="btn-kakao" type="button" onClick={() => openAuth(next)}>카카오로 계속하기</button>
      </main>
    )
  }

  const finalPrice = (quote?.finalPrice ?? product.price) + (feedback ? feedbackFee : 0)
  const card = Boolean(live?.payapp && user.kakaoId && !user.kakaoId.startsWith('sim:'))

  const applyCoupon = async () => {
    if (card) {
      try {
        const result = await api<{ amount: number; discount: number }>('/api/pay/quote', {
          method: 'POST',
          body: JSON.stringify({ productId: product.id, couponCode: code }),
        })
        setQuote({ discount: result.discount, finalPrice: result.amount })
        setError('')
      } catch (reason) {
        setQuote(null)
        setError(reason instanceof Error ? reason.message : '쿠폰을 확인하지 못했어요.')
      }
      return
    }
    const result = quoteCoupon(product.id, code)
    if (!result.ok) {
      setQuote(null)
      setError(result.error)
      return
    }
    setError('')
    setQuote({ discount: result.discount, finalPrice: result.finalPrice })
  }

  const pay = async () => {
    setError('')
    if (!card) {
      const result = purchase(product.id, quote ? code : '', feedback)
      if (!result.ok) {
        setError(result.error)
        return
      }
      navigate(`/start/${result.enrollmentId}`)
      return
    }
    setPaying(true)
    try {
      const prepared = await api<{
        demo?: boolean
        free?: boolean
        order?: Order
        enrollment?: Enrollment
        orderId?: string
        amount?: number
        payurl?: string
      }>('/api/pay/prepare', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, couponCode: quote ? code : '', feedback }),
      })
      if (prepared.free && prepared.order && prepared.enrollment) {
        adoptPurchase(prepared.order, prepared.enrollment)
        navigate(`/start/${prepared.enrollment.id}`)
        return
      }
      if (prepared.demo || !prepared.payurl || prepared.amount == null) {
        setError('페이앱 연동 정보가 서버에 아직 없어요.')
        return
      }
      if (prepared.amount !== finalPrice) {
        const serverBase = feedback ? Math.max(0, prepared.amount - feedbackFee) : prepared.amount
        setQuote({ discount: Math.max(0, product.price - serverBase), finalPrice: serverBase })
        setError('서버에서 계산한 금액으로 고쳤어요. 한 번 더 누르면 그 금액으로 결제해요.')
        return
      }
      window.location.assign(prepared.payurl)
    } catch (reason) {
      setError(payError(reason))
    } finally {
      setPaying(false)
    }
  }

  return (
    <main className="wrap page">
      <button className="back" type="button" onClick={() => navigate(`/c/${product.slug}`)}>← 챌린지</button>
      <h1 className="serif">결제</h1>
      <article className="member-card">
        <h3>{product.title}</h3>
        <p className="muted">{product.days.length}일 · 결제한 날부터 7일 안에 시작{feedback ? ` · 피드백 옵션 ${won(feedbackFee)}` : ''}</p>
        <div className="price" style={{ marginTop: 10 }}>
          {product.compareAt && <s>{won(product.compareAt)}</s>}
          <strong>{won(finalPrice)}</strong>
          {quote && <span className="ok">-{won(quote.discount)}</span>}
        </div>
      </article>
      <label className="field">
        <span>쿠폰 코드</span>
        <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="BREATH10" />
      </label>
      <button
        className="btn-line"
        type="button"
        onClick={() => void applyCoupon()}
      >
        쿠폰 적용
      </button>
      <p className="note" style={{ marginTop: 16 }}>
        {card
          ? '결제 금액은 서버가 다시 계산하고, 페이앱 승인 결과가 서버에 도착한 뒤에만 주문이 생겨요.'
          : live?.payapp
            ? '체험 계정은 카드 청구 없이 진행돼요. 카드 결제는 카카오 로그인으로 가입한 뒤에 열려요.'
            : '페이앱 연동 정보를 넣기 전에는 카드 청구가 없는 데모 결제예요. 시작일과 일차 진행은 그대로 써 볼 수 있어요.'}
      </p>
      {error && <p className="error">{error}</p>}
      <button
        className="btn-primary full"
        type="button"
        style={{ marginTop: 16 }}
        disabled={!ready || paying}
        onClick={() => void pay()}
      >
        {paying ? '결제 창을 여는 중' : ready ? `${won(finalPrice)} ${card ? '카드로 결제' : '데모로 진행'}` : '결제 확인 중'}
      </button>
      <p className="faint">오늘 {koDate(today)} 결제 기준</p>
    </main>
  )
}

function shiftMonth(key: string, delta: number) {
  const [year, month] = key.split('-').map(Number)
  const date = new Date(year, month - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function StartCalendar({
  choices,
  value,
  today,
  onChange,
}: {
  choices: string[]
  value: string
  today: string
  onChange: (iso: string) => void
}) {
  const allowed = useMemo(() => new Set(choices), [choices])
  const [month, setMonth] = useState((value || choices[0] || today).slice(0, 7))
  const [year, mon] = month.split('-').map(Number)
  const pad = new Date(year, mon - 1, 1).getDay()
  const days = new Date(year, mon, 0).getDate()
  const cells = [
    ...Array.from({ length: pad }, () => null),
    ...Array.from({ length: days }, (_, index) => {
      const day = index + 1
      return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }),
  ]
  const canPrev = choices.some((date) => date.slice(0, 7) < month)
  const canNext = choices.some((date) => date.slice(0, 7) > month)

  return (
    <div className="start-cal" role="group" aria-label="1일차를 시작할 날">
      <div className="start-cal-head">
        <button type="button" aria-label="이전 달" disabled={!canPrev} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <strong>{year}년 {mon}월</strong>
        <button type="button" aria-label="다음 달" disabled={!canNext} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="start-cal-week" aria-hidden="true">
        {'일월화수목금토'.split('').map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="start-cal-grid">
        {cells.map((iso, index) => iso ? (
          <button
            key={iso}
            type="button"
            className={[iso === value ? 'on' : '', iso === today ? 'is-today' : ''].filter(Boolean).join(' ')}
            disabled={!allowed.has(iso)}
            aria-pressed={iso === value}
            aria-label={koDate(iso)}
            onClick={() => onChange(iso)}
          >
            {Number(iso.slice(8))}
          </button>
        ) : <span key={`blank-${index}`} />)}
      </div>
    </div>
  )
}

export function SchedulePage() {
  const { enrollmentId = '' } = useParams()
  const navigate = useNavigate()
  const { db, user, today, setSchedule, openAuth } = useStore()
  const enrollment = db.enrollments.find((item) => item.id === enrollmentId && item.userId === user?.id)
  const product = db.content.products.find((item) => item.id === enrollment?.productId)
  const choices = enrollment ? startChoices(enrollment.purchasedOn, enrollment.startDeadline, today) : []
  const [startDate, setStartDate] = useState(enrollment?.startDate && choices.includes(enrollment.startDate) ? enrollment.startDate : choices[0] ?? '')
  const [notifyTime, setNotifyTime] = useState(enrollment?.notifyTime ?? '08:00')
  const [error, setError] = useState('')
  const asked = useRef(false)

  useEffect(() => {
    if (!user && !asked.current) {
      asked.current = true
      openAuth(`/start/${enrollmentId}`)
    }
  }, [user, enrollmentId, openAuth])

  if (!user) return <main className="wrap page"><p>로그인 후 시작일을 정할 수 있어요.</p></main>
  if (!enrollment || !product) return <main className="wrap page"><h1>챌린지를 찾지 못했어요.</h1></main>

  const editable = canEditStart(enrollment.startDate, enrollmentCompleted(enrollment), today)

  return (
    <main className="wrap page">
      <h1 className="serif">시작일</h1>
      <p className="muted">{product.title}. {koDate(enrollment.purchasedOn)} 구매, {koDate(enrollment.startDeadline)}까지 고를 수 있어요.</p>
      {!editable && <p className="note">이미 시작해서 날짜는 고정이에요. 알림 시각은 내 챌린지에서 바꿀 수 있어요.</p>}
      {editable && choices.length === 0 && (
        <p className="note">시작 기간이 지났어요. 운영 관리자에서 마감일을 늘리면 다시 고를 수 있어요.</p>
      )}
      {editable && choices.length > 0 && (
        <>
          <p className="label">1일차를 시작할 날</p>
          <StartCalendar choices={choices} value={startDate} today={today} onChange={setStartDate} />
          <label className="field">
            <span>알림톡 시각</span>
            <select value={notifyTime} onChange={(event) => setNotifyTime(event.target.value)}>
              {TIMES.map((time) => <option key={time}>{time}</option>)}
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          <button
            className="btn-primary full"
            type="button"
            style={{ marginTop: 16 }}
            onClick={() => {
              const result = setSchedule(enrollment.id, startDate, notifyTime)
              if (!result.ok) {
                setError(result.error)
                return
              }
              navigate('/me')
            }}
          >
            이 날짜로 시작하기
          </button>
        </>
      )}
    </main>
  )
}

export function MyPage() {
  const { db, user, today, openAuth, setNotifyTime, logout } = useStore()
  const navigate = useNavigate()
  const mine = db.enrollments.filter((item) => item.userId === user?.id)
  const cards = mine.flatMap((enrollment) => {
    const product = db.content.products.find((item) => item.id === enrollment.productId)
    const order = db.orders.find((item) => item.id === enrollment.orderId)
    const reply = (db.weekComments ?? []).find((item) => item.enrollmentId === enrollment.id && item.comment.trim())
    if (!product || !order) return []
    return [{ enrollment, product, refunded: order.status === 'refunded', reply: reply?.comment }]
  })
  const lead = cards.find((item) => !item.refunded) ?? cards[0]

  if (!user) {
    return (
      <main className="wrap page mine-page">
        <header className="mine-head">
          <p className="mine-hello">내 챌린지</p>
          <h1>구매한 운동이 여기 모여요</h1>
        </header>
        <p className="alerts-note">카카오로 들어오면 오늘 할 일차를 바로 열 수 있어요.</p>
        <button className="btn-kakao" type="button" onClick={() => openAuth('/me')}>카카오로 계속하기</button>
      </main>
    )
  }

  return (
    <main className="wrap page mine-page">
      <header className="mine-head">
        <p className="mine-hello">{user.name}님</p>
        <h1>{lead ? challengeTitle(lead.enrollment, lead.product, lead.refunded, today) : '아직 구매한 챌린지가 없어요'}</h1>
      </header>
      <div className="mine-board">
        <div className="mine-main">
          {cards.length === 0 && (
            <section className="alerts-empty">
              <strong>구매한 챌린지가 없어요</strong>
              <p>지금 할 수 있는 운동부터 골라 보세요.</p>
              <button className="btn-primary" type="button" onClick={() => navigate('/browse')}>챌린지 보기</button>
            </section>
          )}
          {cards.map((item) => (
            <EnrollmentCard
              key={item.enrollment.id}
              enrollment={item.enrollment}
              product={item.product}
              refunded={item.refunded}
              today={today}
              reply={item.reply}
              onOpen={(path) => navigate(path)}
              onTime={(time) => setNotifyTime(item.enrollment.id, time)}
            />
          ))}
        </div>
        <aside className="mine-side">
          <section>
            <h2>내 운동</h2>
            <div className="mine-panel">
              {lead && (
                <button className="mine-row" type="button" onClick={() => navigate(`/basket/${lead.enrollment.id}`)}>
                  <span>
                    <b>연습 바구니</b>
                    <small>마친 날은 여기서 언제든 다시 해요</small>
                  </span>
                  <span className="mine-row-end"><i>{cards.reduce((sum, item) => sum + (item.refunded ? 0 : Object.keys(enrollmentCompleted(item.enrollment)).length), 0)}개</i>›</span>
                </button>
              )}
              <button className="mine-row" type="button" onClick={() => navigate('/records')}>
                <span>
                  <b>내 기록</b>
                  <small>그날 남긴 한 줄을 모아 봐요</small>
                </span>
                <span className="mine-row-end">›</span>
              </button>
            </div>
          </section>
          <section>
            <h2>내 정보</h2>
            <div className="mine-panel">
              <div className="mine-row">
                <span>
                  <b>휴대폰 번호</b>
                  <small>이 브라우저에선 로그인이 유지돼요</small>
                </span>
                <strong>{formatPhone(user.phone)}</strong>
              </div>
            </div>
            <button className="mine-logout" type="button" onClick={logout}>로그아웃</button>
          </section>
        </aside>
      </div>
    </main>
  )
}

function EnrollmentCard({
  enrollment,
  product,
  refunded,
  today,
  reply,
  onOpen,
  onTime,
}: {
  enrollment: Enrollment
  product: Product
  refunded: boolean
  today: string
  reply?: string
  onOpen: (path: string) => void
  onTime: (time: string) => void
}) {
  const state = challengeState(enrollment, product, refunded, today)
  const action = challengeAction(state, enrollment.id)

  return (
    <article className="mine-card">
      <header className="mine-card-head">
        <div>
          <span className="mine-kicker">챌린지</span>
          <h2>{product.title}</h2>
        </div>
        <span className="mine-chip">{product.category} · {product.days.length}일</span>
      </header>
      <StampBoard
        days={product.days}
        label={`${product.days.length}일 출석`}
        stateFor={(day) => dayCell(state, day)}
        onOpen={(day, cell) => {
          const open = cell === 'done' ? `/play/${enrollment.id}/${day}` : action?.href
          if (open) onOpen(open)
        }}
      />
      <p className="mine-note">{challengeNote(state, enrollment)}</p>
      {!refunded && <TimeRow time={enrollment.notifyTime} title={product.title} onTime={onTime} />}
      {reply && (
        <aside className="operator-note">
          <span>1주차에 남긴 말</span>
          <p>{reply}</p>
        </aside>
      )}
      {action && <button className="mine-go" type="button" onClick={() => onOpen(action.href)}>{action.label}</button>}
    </article>
  )
}

function TimeRow({ time, title, onTime }: { time: string; title: string; onTime: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="card-time">
      <div className="alim-bubble">
        <div className="alim-head">알림톡</div>
        <div className="alim-body">
      <span>
        <b>카톡 받는 시간</b>
        <small>이 챌린지 알림만 이 시간에 와요</small>
      </span>
      <span className="mine-time-actions">
        {open ? (
          <select
            autoFocus
            aria-label={`${title} 알림 시각`}
            value={time}
            onBlur={() => setOpen(false)}
            onChange={(event) => {
              onTime(event.target.value)
              setOpen(false)
            }}
          >
            {TIMES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        ) : (
          <>
            <b className="mine-clock">
              <span>{clockParts(time).period}</span>
              {clockParts(time).clock}
            </b>
            <button className="mine-change" type="button" onClick={() => setOpen(true)}>바꾸기</button>
          </>
        )}
      </span>
        </div>
      </div>
    </div>
  )
}

function challengeState(enrollment: Enrollment, product: Product, refunded: boolean, today: string) {
  const map = enrollmentCompleted(enrollment)
  const next = nextIncompleteDay(map, product.days.length)
  const phase = openEnrollment(enrollment, product.days.length, today, refunded ? 'refunded' : 'paid')
  const access = next ? dayAccess({ startDate: enrollment.startDate, completed: map, duration: product.days.length, today }, next) : 'invalid'
  const due = next != null && next > 1 && map[next - 1] ? addDays(map[next - 1], 1) : null
  const late = due != null && today > due
  return { map, next, phase, access, late, due, today }
}

function challengeTitle(enrollment: Enrollment, product: Product, refunded: boolean, today: string) {
  const state = challengeState(enrollment, product, refunded, today)
  if (state.phase === 'refunded') return '환불된 챌린지예요.'
  if (state.phase === 'needs-start') return '시작일을 정하면 1일차가 열려요.'
  if (state.phase === 'completed') return '모든 일차를 마쳤어요.'
  if (state.access === 'waiting') return '오늘은 이미 마쳤어요.'
  if (state.access === 'ready' && state.next) {
    return (
      <>
        오늘은 <em>{state.next}일차</em>예요. {state.late ? (state.due === addDays(today, -1) ? '어제 못 한 것부터 이어서 해요.' : '못 한 날부터 이어서 해요.') : '오늘 차례가 열려 있어요.'}
      </>
    )
  }
  return product.title
}

function challengeNote(state: ReturnType<typeof challengeState>, enrollment: Enrollment): ReactNode {
  if (state.phase === 'refunded') return '진행과 연습이 닫혀 있어요.'
  if (state.phase === 'needs-start') return `${koDate(enrollment.startDeadline)}까지 시작일을 정해 주세요.`
  if (state.phase === 'completed') return '마친 날은 연습 바구니에서 다시 볼 수 있어요.'
  if (state.access === 'waiting') return '다음 날은 내일 열려요.'
  if (state.access === 'ready' && state.next) {
    if (state.late && state.due === addDays(state.today, -1)) {
      return <>어제는 쉬어 갔어요. <b>{state.next}일차</b>가 그대로 기다리고 있어요. 다음 날들은 하루씩 뒤로 밀려요.</>
    }
    if (state.late) return <><b>{state.next}일차</b>가 그대로 기다리고 있어요. 다음 날들은 오늘을 마친 뒤로 밀려요.</>
    return `${state.next}일차를 시작할 수 있어요. 동작 이름은 시작하고 나서 보여요.`
  }
  return '마친 회차만 다시 볼 수 있어요.'
}

function challengeAction(state: ReturnType<typeof challengeState>, enrollmentId: string) {
  if (state.phase === 'refunded') return null
  if (state.phase === 'needs-start') return { label: '시작일 정하기', href: `/start/${enrollmentId}` }
  if (state.phase === 'completed') return { label: '연습 바구니 열기', href: `/basket/${enrollmentId}` }
  if (state.access === 'ready' && state.next) return { label: `${state.next}일차 시작하기`, href: `/go/${enrollmentId}` }
  if (state.access === 'waiting') return null
  return { label: '연습 바구니', href: `/basket/${enrollmentId}` }
}

const PATH_COLUMNS = 4

function stampKeyword(day: { day: number; title: string; keyword?: string; movements: { name: string }[] }) {
  const set = day.keyword?.trim()
  if (set) return set
  const name = day.movements[0]?.name.replace(/\s+/g, '') ?? ''
  if (name.length >= 2 && name.length <= 3) return name
  if (name.length > 3) return name.slice(0, 2)
  return day.title.replace(/\s+/g, '').slice(0, 2) || `${day.day}`
}

function StampBoard({
  days,
  label,
  stateFor,
  onOpen,
}: {
  days: { day: number; title: string; keyword?: string; movements: { name: string }[] }[]
  label: string
  stateFor: (day: number) => 'done' | 'today' | 'locked'
  onOpen?: (day: number, cell: 'done' | 'today' | 'locked') => void
}) {
  const rows: { day: number; title: string; keyword?: string; movements: { name: string }[] }[][] = []
  for (let index = 0; index < days.length; index += PATH_COLUMNS) rows.push(days.slice(index, index + PATH_COLUMNS))
  return (
    <div className="path-board" role="group" aria-label={label}>
      {rows.map((row, rowIndex) => {
        const reverse = rowIndex % 2 === 1
        const padded: (typeof row[number] | null)[] = [...row]
        while (padded.length < PATH_COLUMNS) padded.push(null)
        const visual = reverse ? [...padded].reverse() : padded
        const lastRow = rowIndex === rows.length - 1
        return (
          <div className="path-row" key={row[0].day}>
            {visual.map((item, index) => {
              if (!item) return <span key={`gap-${row[0].day}-${index}`} />
              const cell = stateFor(item.day)
              const word = stampKeyword(item)
              const linked = visual[index + 1] != null
              const turns = !lastRow && item.day === row[row.length - 1].day
              return (
                <button
                  key={item.day}
                  type="button"
                  className={['path-stop', `is-${cell}`, linked ? 'has-link' : '', turns ? (reverse ? 'turns-left' : 'turns-right') : ''].filter(Boolean).join(' ')}
                  disabled={cell === 'locked' || !onOpen}
                  aria-label={cell === 'done' ? `${item.day}일차 ${word} 마침` : cell === 'today' ? `${item.day}일차 ${word} 오늘` : `${item.day}일차 ${word}`}
                  onClick={() => onOpen?.(item.day, cell)}
                >
                  <span className="path-mark"><em className="path-word" data-len={word.length}>{word}</em></span>
                  <small>{cell === 'today' ? '오늘' : item.day}</small>
                </button>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function dayCell(state: ReturnType<typeof challengeState>, day: number) {
  if (state.map[day]) return 'done'
  if (state.next === day && state.access === 'ready') return 'today'
  return 'locked'
}

function clockParts(time: string) {
  const [hourText, minute] = time.split(':')
  const hour = Number(hourText)
  const shown = hour % 12 || 12
  return { period: hour < 12 ? '오전' : '오후', clock: `${shown}:${minute}` }
}

export function BasketPage() {
  const { enrollmentId = '' } = useParams()
  const { db, user, openAuth } = useStore()
  const navigate = useNavigate()
  const groups = db.enrollments.flatMap((enrollment) => {
    if (enrollment.userId !== user?.id) return []
    const product = db.content.products.find((item) => item.id === enrollment.productId)
    const order = db.orders.find((item) => item.id === enrollment.orderId)
    if (!product || !order) return []
    const done = product.days.filter((day) => enrollment.completed[String(day.day)])
    return [{ enrollment, product, refunded: order.status === 'refunded', done }]
  })

  const asked = useRef(false)
  useEffect(() => {
    if (!user && !asked.current) {
      asked.current = true
      openAuth(enrollmentId ? `/basket/${enrollmentId}` : '/basket')
    }
  }, [user, enrollmentId, openAuth])

  if (!user) return <main className="wrap page"><p>로그인이 필요해요.</p></main>

  return (
    <main className="wrap page">
      <button className="back" type="button" onClick={() => navigate('/me')}>← 내 챌린지</button>
      <h1 className="serif">연습 바구니</h1>
      <p className="muted">챌린지마다 마친 회차만 담겨 있어요. 아직 하지 않은 날은 여기에 나오지 않아요.</p>
      {groups.length === 0 ? (
        <p>연습할 챌린지가 없어요.</p>
      ) : (
        <div className="basket-groups">
          {groups.map((group) => (
            <section className="mine-card basket-group" key={group.enrollment.id}>
              <header className="mine-card-head">
                <div>
                  <span className="mine-kicker">챌린지</span>
                  <h2>{group.product.title}</h2>
                </div>
                <span className="mine-chip">{group.product.category} · {group.done.length}개</span>
              </header>
              {group.refunded ? (
                <p className="basket-empty">환불되어 연습이 닫혀 있어요.</p>
              ) : group.done.length === 0 ? (
                <p className="basket-empty">아직 담긴 회차가 없어요.</p>
              ) : (
                <div className="basket-days">
                  {group.done.map((day) => (
                    <article key={day.day}>
                      <div>
                        <strong>{day.day}일차</strong>
                        <h3>{day.title}</h3>
                      </div>
                      <button className="btn-line" type="button" onClick={() => navigate(`/play/${group.enrollment.id}/${day.day}`)}>다시 연습</button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  )
}

export function AlertsPage() {
  const { db, user, today, openAuth, markNoticeRead } = useStore()
  const navigate = useNavigate()
  const notices = useMemo(
    () => db.notifications.filter((notice) => notice.userId === user?.id),
    [db.notifications, user?.id],
  )
  const unread = notices.filter((notice) => !notice.read).length
  const groups = notices.reduce<{ day: string; items: typeof notices }[]>((list, notice) => {
    const day = notice.createdAt.slice(0, 10)
    const last = list.at(-1)
    if (last?.day === day) last.items.push(notice)
    else list.push({ day, items: [notice] })
    return list
  }, [])

  if (!user) {
    return (
      <main className="wrap page alerts-page">
        <header className="alerts-head">
          <h1>알림</h1>
        </header>
        <p className="alerts-note">카카오로 들어오면 도착한 알림을 볼 수 있어요.</p>
        <button className="btn-kakao" type="button" onClick={() => openAuth('/alerts')}>카카오로 계속하기</button>
      </main>
    )
  }

  return (
    <main className="wrap page alerts-page">
      <header className="alerts-head">
        <div>
          <p className="alerts-kicker">바디문해력</p>
          <h1>알림</h1>
        </div>
        <span className={unread > 0 ? 'alerts-count' : 'alerts-count is-clear'}>{unread > 0 ? `${unread}개 새 알림` : '모두 읽음'}</span>
      </header>
      <p className="alerts-note">정한 시각이 지나면 오늘 운동이 여기 쌓여요. 발송 키가 연결되어 있으면 같은 문구가 알림톡으로도 갑니다.</p>
      {notices.length === 0 ? (
        <section className="alerts-empty">
          <strong>아직 도착한 알림이 없어요</strong>
          <p>시작일과 알림 시각이 지나면 오늘 할 운동이 여기로 옵니다.</p>
        </section>
      ) : (
        groups.map((group) => (
          <section className="alerts-day" key={group.day}>
            <h2>{group.day === today ? '오늘' : koDate(group.day)}</h2>
            <ol>
              {group.items.map((notice) => (
                <li key={notice.id} className={notice.read ? 'is-read' : 'is-new'}>
                  <article>
                    <div className="alerts-meta">
                      <span className="alerts-kind"><i />{noticeLabel(notice.kind)}{notice.read ? '' : ' · 새 알림'}</span>
                      <time dateTime={notice.createdAt}>{notice.createdAt.split('T')[1]?.slice(0, 5)}</time>
                    </div>
                    <h3>{notice.title}</h3>
                    <p>{notice.body}</p>
                    <button
                      type="button"
                      onClick={() => {
                        markNoticeRead(notice.id)
                        navigate(notice.href.replace('#', ''))
                      }}
                    >
                      {notice.buttonLabel}
                    </button>
                  </article>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </main>
  )
}

function noticeLabel(kind: 'daily' | 'remind-start' | 'done' | 'reply') {
  if (kind === 'remind-start') return '시작일'
  if (kind === 'done') return '완주'
  if (kind === 'reply') return '1주차'
  return '오늘 운동'
}

export function GoPage() {
  const { enrollmentId = '' } = useParams()
  const navigate = useNavigate()
  const { db, user, today, openAuth, markEnrollmentRead } = useStore()
  const asked = useRef(false)
  const enrollment = db.enrollments.find((item) => item.id === enrollmentId && item.userId === user?.id)
  const product = db.content.products.find((item) => item.id === enrollment?.productId)

  useEffect(() => {
    if (!user) {
      if (!asked.current) {
        asked.current = true
        openAuth(`/go/${enrollmentId}`)
      }
      return
    }
    if (!enrollment || !product) {
      navigate('/me', { replace: true })
      return
    }
    markEnrollmentRead(enrollment.id)
    const map = enrollmentCompleted(enrollment)
    const next = nextIncompleteDay(map, product.days.length)
    if (next == null) {
      navigate(`/basket/${enrollment.id}`, { replace: true })
      return
    }
    const access = dayAccess({ startDate: enrollment.startDate, completed: map, duration: product.days.length, today }, next)
    if (access === 'needs-start') navigate(`/start/${enrollment.id}`, { replace: true })
    else if (access !== 'ready') navigate('/me', { replace: true })
  }, [user, enrollment, product, enrollmentId, today, navigate, openAuth, markEnrollmentRead])

  if (!user || !enrollment || !product) return <p className="center-note">오늘의 운동으로 들어가는 중이에요.</p>

  const map = enrollmentCompleted(enrollment)
  const next = nextIncompleteDay(map, product.days.length)
  const day = product.days.find((item) => item.day === next)
  const access = next ? dayAccess({ startDate: enrollment.startDate, completed: map, duration: product.days.length, today }, next) : 'invalid'
  if (!day || access !== 'ready') return <p className="center-note">오늘의 운동으로 들어가는 중이에요.</p>

  const done = Object.keys(map).length
  const template = db.content.templates.find((item) => item.id === day.templateId)
  const reply = (db.weekComments ?? []).find((item) => item.enrollmentId === enrollment.id && item.comment.trim())

  return (
    <main className="app-bg">
      <div className="app-col">
        <header className="player-top">
          <strong>바디문해력</strong>
          <button className="home-mark" type="button" aria-label="홈" onClick={() => navigate('/me')}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path fill="currentColor" d="M12 3.1 3 11h2.15v8.7c0 .66.54 1.2 1.2 1.2h4.15v-5.5h3v5.5h4.15c.66 0 1.2-.54 1.2-1.2V11H21L12 3.1Z" />
            </svg>
          </button>
        </header>
        <div className="arrive">
          <p className="arrive-date">{koDate(today)} · {day.day}일차</p>
          <h1>{user.name}님, 오늘의 운동이 도착했어요</h1>
          {reply && (
            <aside className="operator-note">
              <span>1주차에 남긴 말</span>
              <p>{reply.comment}</p>
            </aside>
          )}
          <article className="arrive-card">
            <div className="arrive-card-top">
              <div>
                <b>{product.title}</b>
                <p className="arrive-kicker">Day {day.day} · {template?.name ?? '오늘의 인증'}</p>
              </div>
              <em>{done}/{product.days.length}</em>
            </div>
            <h2>{day.title}</h2>
            <p className="muted">{day.summary}</p>
            <section className="course" aria-label={`${product.days.length}일 코스, 도장 ${done}개, 오늘은 ${day.day}일차`}>
              <div className="course-head">
                <div>
                  <span className="course-kicker">챌린지</span>
                  <b>{product.title}</b>
                </div>
                <span className="course-count">도장 {done}개</span>
              </div>
              <StampBoard
                days={product.days}
                label={`${product.days.length}일 출석`}
                stateFor={(itemDay) => (itemDay === day.day ? 'today' : map[itemDay] ? 'done' : 'locked')}
                onOpen={(itemDay, cell) => navigate(cell === 'done' ? `/play/${enrollment.id}/${itemDay}` : `/play/${enrollment.id}/${day.day}`)}
              />
              <p className="sticker-note">그날 운동을 마치면 그 칸에 도장이 찍혀요.</p>
            </section>
            <button className="btn-primary full" type="button" onClick={() => navigate(`/play/${enrollment.id}/${day.day}`)}>오늘 운동하기</button>
          </article>
        </div>
      </div>
    </main>
  )
}

export function RecordsPage() {
  const { db, user, openAuth } = useStore()
  const navigate = useNavigate()
  const asked = useRef(false)
  useEffect(() => {
    if (!user && !asked.current) {
      asked.current = true
      openAuth('/records')
    }
  }, [user, openAuth])

  if (!user) return <main className="wrap page"><p>로그인이 필요해요.</p></main>
  const notes = db.submissions
    .filter((item) => item.userId === user.id)
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))

  return (
    <main className="wrap page mine-page">
      <button className="back" type="button" onClick={() => navigate('/me')}>← 내 챌린지</button>
      <header className="mine-head">
        <p className="mine-hello">내 기록</p>
        <h1>그날 남긴 한 줄</h1>
      </header>
      {notes.length === 0 ? (
        <section className="alerts-empty">
          <strong>아직 남긴 기록이 없어요</strong>
          <p>운동을 마치면 그 날의 한 줄이 여기 모여요.</p>
        </section>
      ) : (
        <div className="record-list">
          {notes.map((item) => {
            const product = db.content.products.find((entry) => entry.id === item.productId)
            const photo = item.note.startsWith('data:image')
            return (
              <article key={item.id}>
                <p>{product?.title ?? item.category} · {item.day}일차</p>
                <time>{koDate(item.createdAt.slice(0, 10))}</time>
                {photo ? <img src={item.note} alt={`${item.day}일차 사진`} /> : <strong>{item.note}</strong>}
              </article>
            )
          })}
        </div>
      )}
    </main>
  )
}

function payQuery() {
  const hash = window.location.hash
  const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : window.location.search.replace(/^\?/, '')
  return new URLSearchParams(query)
}

function payError(reason: unknown) {
  if (reason instanceof Error && reason.message) return reason.message
  if (typeof reason === 'object' && reason && 'message' in reason) {
    const message = (reason as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  return '결제에 실패했어요.'
}

export function PaySuccess() {
  const navigate = useNavigate()
  const { adoptPurchase } = useStore()
  const [error, setError] = useState('')
  const once = useRef(false)

  useEffect(() => {
    if (once.current) return
    once.current = true
    const orderId = payQuery().get('orderId') || ''
    let stopped = false
    const started = Date.now()
    const look = async () => {
      while (!stopped && Date.now() - started < 30000) {
        try {
          const result = await api<{ status: string; order?: Order; enrollment?: Enrollment }>(`/api/pay/status?orderId=${encodeURIComponent(orderId)}`)
          if (result.status === 'paid' && result.order && result.enrollment) {
            adoptPurchase(result.order, result.enrollment)
            navigate(`/start/${result.enrollment.id}`, { replace: true })
            return
          }
        } catch (reason) {
          if (reason instanceof Error && !reason.message.includes('확인할 주문')) {
            setError(reason.message)
            return
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500))
      }
      if (!stopped) setError('페이앱 승인 결과가 아직 서버에 도착하지 않았어요. 잠시 뒤 내 챌린지를 다시 열어 주세요.')
    }
    void look()
    return () => {
      stopped = true
    }
  }, [adoptPurchase, navigate])

  return (
    <main className="wrap page">
      <h1 className="serif">{error ? '결제를 끝내지 못했어요' : '카드 승인을 확인하고 있어요'}</h1>
      <p className="muted">{error || '서버에서 금액과 승인 결과를 맞추는 중이에요.'}</p>
    </main>
  )
}

export function PayFail() {
  const navigate = useNavigate()
  const params = payQuery()
  const message = params.get('message') || '카드 결제가 취소되었어요.'
  return (
    <main className="wrap page">
      <h1 className="serif">결제가 취소되었어요</h1>
      <p className="muted">{message}</p>
      <button className="btn-primary" type="button" onClick={() => navigate(-1)}>돌아가기</button>
    </main>
  )
}
