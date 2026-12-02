import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  canEditStart,
  dayAccess,
  enrollmentCompleted,
  formatPhone,
  koDate,
  nextIncompleteDay,
  openEnrollment,
  startChoices,
  won,
} from '../lib/rules'
import { useStore } from '../store'
import type { Enrollment, Product } from '../types'

const TIMES = Array.from({ length: 33 }, (_, index) => {
  const minutes = 6 * 60 + index * 30
  const h = String(Math.floor(minutes / 60)).padStart(2, '0')
  const m = String(minutes % 60).padStart(2, '0')
  return `${h}:${m}`
})

export function CheckoutPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { db, user, today, openAuth, quoteCoupon, purchase } = useStore()
  const product = db.content.products.find((item) => item.slug === slug && item.status === 'published')
  const [code, setCode] = useState('')
  const [quote, setQuote] = useState<{ discount: number; finalPrice: number } | null>(null)
  const [error, setError] = useState('')
  const asked = useRef(false)

  useEffect(() => {
    if (!user && product && !asked.current) {
      asked.current = true
      openAuth(`/checkout/${product.slug}`)
    }
  }, [user, product, openAuth])

  if (!product) return <main className="wrap page"><h1>구매할 수 없는 챌린지예요.</h1></main>
  if (!user) {
    return (
      <main className="wrap page">
        <h1 className="serif">로그인이 필요해요</h1>
        <button className="btn-kakao" type="button" onClick={() => openAuth(`/checkout/${product.slug}`)}>카카오로 계속하기</button>
      </main>
    )
  }

  const finalPrice = quote?.finalPrice ?? product.price

  return (
    <main className="wrap page">
      <button className="back" type="button" onClick={() => navigate(`/c/${product.slug}`)}>← 챌린지</button>
      <h1 className="serif">결제</h1>
      <article className="member-card">
        <h3>{product.title}</h3>
        <p className="muted">{product.days.length}일 · 결제한 날부터 7일 안에 시작</p>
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
        onClick={() => {
          const result = quoteCoupon(product.id, code)
          if (!result.ok) {
            setQuote(null)
            setError(result.error)
            return
          }
          setError('')
          setQuote({ discount: result.discount, finalPrice: result.finalPrice })
        }}
      >
        쿠폰 적용
      </button>
      <p className="note" style={{ marginTop: 16 }}>지금은 카드 실결제가 아니라 운영 확인용 데모 결제예요. 결제 대행을 연결하기 전에도 시작일과 일차 진행은 그대로 써 볼 수 있어요.</p>
      {error && <p className="error">{error}</p>}
      <button
        className="btn-primary full"
        type="button"
        style={{ marginTop: 16 }}
        onClick={() => {
          const result = purchase(product.id, quote ? code : '')
          if (!result.ok) {
            setError(result.error)
            return
          }
          navigate(`/start/${result.enrollmentId}`)
        }}
      >
        {won(finalPrice)} 결제하고 시작일 고르기
      </button>
      <p className="faint">오늘 {koDate(today)} 결제 기준</p>
    </main>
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
          <div className="choice-grid">
            {choices.map((date) => (
              <button key={date} className={startDate === date ? 'choice on' : 'choice'} type="button" onClick={() => setStartDate(date)}>
                {koDate(date)}
              </button>
            ))}
          </div>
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
  const { db, user, today, openAuth, setNotifyTime } = useStore()
  const navigate = useNavigate()
  const mine = db.enrollments.filter((item) => item.userId === user?.id)

  if (!user) {
    return (
      <main className="wrap page">
        <h1 className="serif">내 챌린지</h1>
        <p className="muted">카카오로 들어오면 구매한 챌린지와 오늘 일차가 여기 모여요.</p>
        <button className="btn-kakao" type="button" onClick={() => openAuth('/me')}>카카오로 계속하기</button>
      </main>
    )
  }

  return (
    <main className="wrap page">
      <h1 className="serif">{user.name}님의 챌린지</h1>
      <p className="muted">{formatPhone(user.phone)} · 이 브라우저에서는 로그인이 유지돼요.</p>
      {mine.length === 0 && (
        <article className="member-card">
          <p>아직 구매한 챌린지가 없어요.</p>
          <button className="btn-primary" type="button" onClick={() => navigate('/?to=challenges')}>챌린지 보기</button>
        </article>
      )}
      <div className="cards" style={{ marginTop: 16 }}>
        {mine.map((enrollment) => {
          const product = db.content.products.find((item) => item.id === enrollment.productId)
          const order = db.orders.find((item) => item.id === enrollment.orderId)
          if (!product || !order) return null
          return (
            <EnrollmentCard
              key={enrollment.id}
              enrollment={enrollment}
              product={product}
              refunded={order.status === 'refunded'}
              today={today}
              onTime={(time) => setNotifyTime(enrollment.id, time)}
              onOpen={(path) => navigate(path)}
            />
          )
        })}
      </div>
    </main>
  )
}

function EnrollmentCard({
  enrollment,
  product,
  refunded,
  today,
  onTime,
  onOpen,
}: {
  enrollment: Enrollment
  product: Product
  refunded: boolean
  today: string
  onTime: (time: string) => void
  onOpen: (path: string) => void
}) {
  const map = enrollmentCompleted(enrollment)
  const done = Object.keys(map).length
  const next = nextIncompleteDay(map, product.days.length)
  const phase = openEnrollment(enrollment, product.days.length, today, refunded ? 'refunded' : 'paid')
  const access = next ? dayAccess({ startDate: enrollment.startDate, completed: map, duration: product.days.length, today }, next) : 'invalid'
  const late = next != null && next > 1 && Boolean(map[next - 1]) && today > addDay(map[next - 1] as string)

  let action = '연습 바구니'
  let href = `/basket/${enrollment.id}`
  let note = '마친 회차만 다시 볼 수 있어요.'
  if (phase === 'refunded') {
    note = '환불된 챌린지예요.'
    action = ''
  } else if (phase === 'needs-start') {
    note = `${koDate(enrollment.startDeadline)}까지 시작일을 정해 주세요.`
    action = '시작일 정하기'
    href = `/start/${enrollment.id}`
  } else if (phase === 'completed') {
    note = '모든 일차를 마쳤어요. 연습 바구니에서 다시 볼 수 있어요.'
  } else if (access === 'ready' && next) {
    note = late ? `놓친 ${next}일차부터 다시 열렸어요. 그 다음 날은 오늘을 마친 뒤로 밀려요.` : `${next}일차를 시작할 수 있어요. 동작 이름은 시작 후에 보여요.`
    action = '오늘 운동하기'
    href = `/go/${enrollment.id}`
  } else if (access === 'waiting') {
    note = '오늘은 이미 일차를 마쳤어요. 다음 날은 내일 열려요.'
  }

  return (
    <article className="member-card">
      <span className="pill">{product.category}</span>
      <h3>{product.title}</h3>
      <p className="muted">{done} / {product.days.length}일</p>
      <div className="progress-line"><span style={{ width: `${product.days.length ? (done / product.days.length) * 100 : 0}%` }} /></div>
      <p>{note}</p>
      {phase !== 'refunded' && (
        <label className="field">
          <span>알림 시각</span>
          <select value={enrollment.notifyTime} onChange={(event) => onTime(event.target.value)}>
            {TIMES.map((time) => <option key={time}>{time}</option>)}
          </select>
        </label>
      )}
      <div className="row-actions" style={{ marginTop: 12 }}>
        {action && <button className="btn-primary" type="button" onClick={() => onOpen(href)}>{action}</button>}
        {done > 0 && phase !== 'refunded' && (
          <button className="btn-line" type="button" onClick={() => onOpen(`/basket/${enrollment.id}`)}>연습 바구니</button>
        )}
      </div>
    </article>
  )
}

export function BasketPage() {
  const { enrollmentId = '' } = useParams()
  const { db, user, openAuth } = useStore()
  const navigate = useNavigate()
  const enrollment = db.enrollments.find((item) => item.id === enrollmentId && item.userId === user?.id)
  const product = db.content.products.find((item) => item.id === enrollment?.productId)

  const asked = useRef(false)
  useEffect(() => {
    if (!user && !asked.current) {
      asked.current = true
      openAuth(`/basket/${enrollmentId}`)
    }
  }, [user, enrollmentId, openAuth])

  if (!user) return <main className="wrap page"><p>로그인이 필요해요.</p></main>
  if (!enrollment || !product) return <main className="wrap page"><h1>연습할 챌린지가 없어요.</h1></main>

  const done = product.days.filter((day) => enrollment.completed[String(day.day)])

  return (
    <main className="wrap page">
      <button className="back" type="button" onClick={() => navigate('/me')}>← 내 챌린지</button>
      <h1 className="serif">연습 바구니</h1>
      <p className="muted">이미 마친 회차만 담겨 있어요. 아직 하지 않은 날은 여기에 나오지 않아요.</p>
      <div className="cards">
        {done.length === 0 && <p>아직 담긴 회차가 없어요.</p>}
        {done.map((day) => (
          <article className="member-card" key={day.day}>
            <strong>{day.day}일차</strong>
            <h3>{day.title}</h3>
            <button className="btn-line" type="button" onClick={() => navigate(`/play/${enrollment.id}/${day.day}`)}>다시 연습</button>
          </article>
        ))}
      </div>
    </main>
  )
}

export function AlertsPage() {
  const { db, user, openAuth, markNoticeRead } = useStore()
  const navigate = useNavigate()
  const notices = useMemo(
    () => db.notifications.filter((notice) => notice.userId === user?.id),
    [db.notifications, user?.id],
  )

  if (!user) {
    return (
      <main className="wrap page">
        <h1 className="serif">알림</h1>
        <button className="btn-kakao" type="button" onClick={() => openAuth('/alerts')}>카카오로 계속하기</button>
      </main>
    )
  }

  return (
    <main className="wrap page">
      <h1 className="serif">알림톡</h1>
      <p className="muted">깃허브 페이지에는 서버가 없어서, 정한 시각 이후에 사이트를 열면 같은 문구의 알림이 여기에 쌓여요. 실제 카카오 발송은 비즈니스 채널을 연결하면 이 문구를 그대로 씁니다.</p>
      <div className="cards" style={{ marginTop: 16 }}>
        {notices.length === 0 && <p>아직 도착한 알림이 없어요. 시작일과 알림 시각이 지나면 생겨요.</p>}
        {notices.map((notice) => (
          <article className="talk" key={notice.id}>
            <div className="talk-card">
              <p className="talk-label">알림톡 · 바디문해력 {notice.read ? '' : '· 새 알림'}</p>
              <strong>{notice.title}</strong>
              <p>{notice.body}</p>
              <button
                className="talk-button"
                type="button"
                style={{ width: '100%', border: 0 }}
                onClick={() => {
                  markNoticeRead(notice.id)
                  navigate(notice.href.replace('#', ''))
                }}
              >
                {notice.buttonLabel}
              </button>
            </div>
          </article>
        ))}
      </div>
      <p style={{ marginTop: 16 }}><Link to="/me">내 챌린지로</Link></p>
    </main>
  )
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
  const movement = day.movements[0]
  const template = db.content.templates.find((item) => item.id === day.templateId)

  return (
    <main className="app-bg">
      <div className="app-col">
        <header className="player-top">
          <strong>바디문해력</strong>
          <button className="text-btn" type="button" onClick={() => navigate('/me')}>메인</button>
        </header>
        <div className="arrive">
          <p className="arrive-date">{koDate(today)} · {day.day}일차</p>
          <h1>{user.name}님, 오늘의 운동이 도착했어요</h1>
          <article className="arrive-card">
            <div className="arrive-card-top">
              <div>
                <b>{product.title}</b>
                <span className="step-chip">Day {day.day} · {template?.name ?? '오늘의 인증'}</span>
              </div>
              <em>{done}/{product.days.length}</em>
            </div>
            <h2>{day.title}</h2>
            <p>{movement?.description || day.summary}</p>
            <p className="muted">{day.summary}</p>
            <div className="day-dots">
              {product.days.map((item) => {
                const state = item.day === day.day ? 'today' : map[item.day] ? 'done' : 'locked'
                return (
                  <button
                    key={item.day}
                    type="button"
                    className={`day-dot ${state}`}
                    disabled={state === 'locked'}
                    onClick={() => navigate(state === 'done' ? `/play/${enrollment.id}/${item.day}` : `/play/${enrollment.id}/${day.day}`)}
                  >
                    {item.day}
                  </button>
                )
              })}
            </div>
            <button className="btn-primary full" type="button" onClick={() => navigate(`/play/${enrollment.id}/${day.day}`)}>오늘 운동하기</button>
          </article>
        </div>
      </div>
    </main>
  )
}

function addDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
}
