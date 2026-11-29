import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { VideoGate } from '../components/VideoGate'
import { dayAccess, enrollmentCompleted, nextIncompleteDay } from '../lib/rules'
import { useStore } from '../store'
import type { ChallengeDay, Product } from '../types'

type Step =
  | { kind: 'cover' }
  | { kind: 'plan' }
  | { kind: 'video'; index: number }
  | { kind: 'practice'; index: number }
  | { kind: 'submit' }

export function PlayerPage({ preview = false }: { preview?: boolean }) {
  const params = useParams()
  const navigate = useNavigate()
  const { db, user, today, completeDay, openAuth } = useStore()

  if (preview) {
    if (!db.adminSession) {
      return (
        <main className="app-bg">
          <div className="app-col app-body">
            <h1>관리자 미리보기예요.</h1>
            <button className="btn-primary" type="button" onClick={() => navigate('/admin')}>운영 관리로</button>
          </div>
        </main>
      )
    }
    const product = db.content.products.find((item) => item.id === params.productId)
    const day = product?.days.find((item) => item.day === Number(params.day))
    if (!product || !day) return <main className="center-note">일차를 찾지 못했어요.</main>
    return (
      <Runner
        product={product}
        day={day}
        practice={false}
        preview
        onDone={() => ({ ok: true })}
        onClose={() => navigate('/admin')}
      />
    )
  }

  const enrollment = db.enrollments.find((item) => item.id === params.enrollmentId)
  const product = db.content.products.find((item) => item.id === enrollment?.productId)
  const order = db.orders.find((item) => item.id === enrollment?.orderId)
  const dayNumber = Number(params.day)

  if (!user) {
    return (
      <main className="app-bg">
        <div className="app-col app-body">
          <h1>로그인이 필요해요.</h1>
          <button className="btn-kakao" type="button" onClick={() => openAuth(`/play/${params.enrollmentId}/${params.day}`)}>카카오로 계속하기</button>
        </div>
      </main>
    )
  }
  if (!enrollment || enrollment.userId !== user.id || !product || !order) {
    return <Blocked onBack={() => navigate('/me')} title="챌린지를 찾지 못했어요." body="내 챌린지에서 다시 들어와 주세요." />
  }
  if (order.status === 'refunded') {
    return <Blocked onBack={() => navigate('/me')} title="환불된 챌린지예요." body="진행과 연습이 닫혀 있어요." />
  }

  const map = enrollmentCompleted(enrollment)
  const access = dayAccess({ startDate: enrollment.startDate, completed: map, duration: product.days.length, today }, dayNumber)
  if (access === 'future' || access === 'invalid') {
    return <Blocked onBack={() => navigate('/me')} title="아직 열리지 않은 일차예요." body="끝난 회차만 연습 바구니에서 다시 볼 수 있어요." />
  }
  if (access === 'needs-start') {
    return <Blocked onBack={() => navigate(`/start/${enrollment.id}`)} title="시작일이 필요해요." body="시작일을 고른 뒤에 1일차가 열려요." action="시작일 정하기" />
  }
  if (access === 'waiting') {
    return <Blocked onBack={() => navigate('/me')} title="오늘은 여기까지예요." body="다음 일차는 예정된 날에 열리고, 놓치면 그 일차부터 다시 할 수 있어요." />
  }

  const day = product.days.find((item) => item.day === dayNumber)
  if (!day) return <Blocked onBack={() => navigate('/me')} title="일차를 찾지 못했어요." body="" />
  const practice = access === 'practice'

  return (
    <Runner
      product={product}
      day={day}
      practice={practice}
      onDone={(note) => {
        if (practice) return { ok: true as const }
        return completeDay(enrollment.id, day.day, note)
      }}
      onClose={() => navigate(practice ? `/basket/${enrollment.id}` : '/me')}
      basketHref={practice ? undefined : `/basket/${enrollment.id}`}
      finalDay={nextIncompleteDay({ ...map, [day.day]: today }, product.days.length) == null}
    />
  )
}

function Runner({
  product,
  day,
  practice,
  preview = false,
  onDone,
  onClose,
  basketHref,
  finalDay,
}: {
  product: Product
  day: ChallengeDay
  practice: boolean
  preview?: boolean
  onDone?: (note: string) => { ok: true } | { ok: false; error: string }
  onClose?: () => void
  basketHref?: string
  finalDay?: boolean
}) {
  const navigate = useNavigate()
  const steps = useMemo(() => buildSteps(day, practice), [day, practice])
  const [index, setIndex] = useState(0)
  const [watched, setWatched] = useState<string[]>([])
  const [checked, setChecked] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [finished, setFinished] = useState(false)
  const step = steps[index]
  const movement = step && (step.kind === 'video' || step.kind === 'practice') ? day.movements[step.index] : undefined

  const canNext = (() => {
    if (!step) return false
    if (step.kind === 'video' && movement && !preview && !practice && !watched.includes(movement.id)) return false
    if (step.kind === 'practice' && movement && !preview && !practice && !checked.includes(movement.id)) return false
    return true
  })()

  if (finished) {
    return (
      <main className="app-bg">
        <div className="app-col">
          <div className="player-body">
            <p className="eyebrow">{product.category}</p>
            <h1>{finalDay ? '챌린지를 모두 마쳤어요.' : '오늘의 몸을 읽었어요.'}</h1>
            <p className="muted">
              {finalDay
                ? '마친 회차는 연습 바구니에 남아 있어요.'
                : '이 회차는 연습 바구니에 담겼어요. 다음 일차는 내일 열리고, 오늘을 놓쳤더라도 그 다음 날로 넘어가지 않아요.'}
            </p>
          </div>
          <div className="player-dock">
            {basketHref && <button className="btn-line" type="button" onClick={() => navigate(basketHref)}>연습 바구니</button>}
            <button className="btn-primary" type="button" onClick={onClose}>닫기</button>
          </div>
        </div>
      </main>
    )
  }

  if (!step) return null

  return (
    <main className="app-bg">
      <div className="app-col">
        <header className="player-top">
          <strong>{practice ? '연습' : preview ? '미리보기' : `${day.day}일차`} · {index + 1}/{steps.length}</strong>
          <button className="text-btn" type="button" onClick={onClose ?? (() => navigate('/me'))}>닫기</button>
        </header>
        <div className="player-body">
          {preview && <p className="note">관리자 미리보기라 영상 시청 제한 없이 순서를 확인할 수 있어요.</p>}
          {step.kind === 'cover' && (
            <>
              <p className="eyebrow">{product.title}</p>
              <h1>{day.day}일차</h1>
              <p className="muted">시작하기를 누르면 오늘 동작의 이름과 순서가 열려요.</p>
            </>
          )}
          {step.kind === 'plan' && (
            <>
              <p className="eyebrow">{day.day}일차</p>
              <h1>{day.title}</h1>
              <p className="muted">{day.summary}</p>
              <ol className="order">
                {orderOf(day, practice).map((item, itemIndex) => (
                  <li key={item}><span className="num">{itemIndex + 1}</span><span>{item}</span></li>
                ))}
              </ol>
            </>
          )}
          {step.kind === 'video' && movement && (
            <>
              <p className="eyebrow">영상</p>
              <h1>{movement.name}</h1>
              <VideoGate
                url={movement.videoUrl}
                enforce={!preview && !practice && !watched.includes(movement.id)}
                onWatched={() => setWatched((current) => current.includes(movement.id) ? current : [...current, movement.id])}
              />
              <p className="muted" style={{ marginTop: 16 }}>{movement.description}</p>
            </>
          )}
          {step.kind === 'practice' && movement && (
            <>
              <p className="eyebrow">직접 따라 하기</p>
              <h1>{movement.name}</h1>
              <p className="muted">{movement.practice}</p>
              {!practice && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={checked.includes(movement.id)}
                    onChange={(event) => {
                      setChecked((current) => event.target.checked ? [...current, movement.id] : current.filter((id) => id !== movement.id))
                    }}
                  />
                  <span>이 동작을 직접 해봤어요.</span>
                </label>
              )}
            </>
          )}
          {step.kind === 'submit' && (
            <>
              <p className="eyebrow">제출</p>
              <h1>오늘을 마칠게요.</h1>
              <label className="field">
                <span>오늘 몸의 느낌 (선택)</span>
                <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="숨이 편해졌는지, 어디가 아직 무거운지 한 줄이면 충분해요." />
              </label>
            </>
          )}
          {error && <p className="error">{error}</p>}
        </div>
        <div className="player-dock">
          <button className="btn-line" type="button" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))}>이전</button>
          <button
            className="btn-primary"
            type="button"
            disabled={!canNext}
            onClick={() => {
              if (step.kind === 'submit') {
                const result = onDone?.(note) ?? { ok: true as const }
                if (!result.ok) {
                  setError(result.error)
                  return
                }
                setFinished(true)
                return
              }
              if (practice && index === steps.length - 1) {
                onClose?.()
                return
              }
              setIndex((value) => Math.min(steps.length - 1, value + 1))
            }}
          >
            {step.kind === 'cover' ? '시작하기' : step.kind === 'submit' ? '제출하기' : index === steps.length - 1 && practice ? '연습 마치기' : '다음'}
          </button>
        </div>
      </div>
    </main>
  )
}

function buildSteps(day: ChallengeDay, practice: boolean): Step[] {
  const steps: Step[] = practice ? [{ kind: 'plan' }] : [{ kind: 'cover' }, { kind: 'plan' }]
  day.movements.forEach((_, movementIndex) => {
    steps.push({ kind: 'video', index: movementIndex })
    steps.push({ kind: 'practice', index: movementIndex })
  })
  if (!practice) steps.push({ kind: 'submit' })
  return steps
}

function orderOf(day: ChallengeDay, practice: boolean): string[] {
  const items: string[] = []
  for (const movement of day.movements) {
    items.push(`영상 · ${movement.name}`)
    items.push(`따라 하기 · ${movement.name}`)
  }
  if (!practice) items.push('제출')
  return items
}

function Blocked({ title, body, onBack, action = '내 챌린지' }: { title: string; body: string; onBack: () => void; action?: string }) {
  return (
    <main className="app-bg">
      <div className="app-col app-body">
        <h1 className="serif">{title}</h1>
        <p className="muted">{body}</p>
        <button className="btn-primary" type="button" onClick={onBack}>{action}</button>
      </div>
    </main>
  )
}
