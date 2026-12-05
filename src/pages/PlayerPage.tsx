import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { VideoGate } from '../components/VideoGate'
import { BreathGuide } from '../components/BreathGuide'
import { dayAccess, enrollmentCompleted, nextIncompleteDay } from '../lib/rules'
import { useStore } from '../store'
import type { BreathPhase, ChallengeDay, Movement, Product, ProofTemplate } from '../types'

type Step =
  | { kind: 'video'; index: number }
  | { kind: 'sets'; index: number }
  | { kind: 'proof' }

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
        key={`${product.id}-${day.day}-preview`}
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
      key={`${enrollment.id}-${day.day}-${practice ? 'practice' : 'live'}`}
      product={product}
      day={day}
      practice={practice}
      onDone={(note) => {
        if (practice) return { ok: true as const }
        return completeDay(enrollment.id, day.day, note)
      }}
      onClose={() => navigate(practice ? `/basket/${enrollment.id}` : `/go/${enrollment.id}`)}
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
  const { db } = useStore()
  const browsing = preview || db.adminSession
  const steps = useMemo(() => buildSteps(day, practice), [day, practice])
  const template = useMemo(() => resolveTemplate(db.content.templates, day.templateId), [db.content.templates, day.templateId])
  const [index, setIndex] = useState(0)
  const [setsDone, setSetsDone] = useState<string[]>([])
  const [watched, setWatched] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [count, setCount] = useState('')
  const [photo, setPhoto] = useState('')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState('')
  const [finished, setFinished] = useState(false)
  const step = steps[index]
  const movement = step && step.kind !== 'proof' ? day.movements[step.index] : undefined

  const canNext = (() => {
    if (!step) return false
    if (step.kind === 'video' && movement && !browsing && !practice && !watched.includes(movement.id)) return false
    if (step.kind === 'sets' && movement && !browsing && !setsDone.includes(movement.id)) return false
    if (step.kind === 'proof' && !preview && !practice) return proofReady(template, { note, count, photo, checked })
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
          <button className="text-btn" type="button" onClick={onClose ?? (() => navigate('/me'))}>‹</button>
          <strong>{product.title} · Day {day.day}</strong>
          <span />
        </header>
        <div className="step-bars" role={browsing ? 'tablist' : undefined} aria-hidden={browsing ? undefined : true} aria-label={browsing ? '단계' : undefined}>
          {steps.map((item, itemIndex) => browsing ? (
            <button
              key={`${item.kind}-${itemIndex}`}
              type="button"
              role="tab"
              aria-selected={itemIndex === index}
              className={itemIndex <= index ? 'on' : ''}
              aria-label={`${itemIndex + 1}단계 ${stepLabel(item)}`}
              onClick={() => setIndex(itemIndex)}
            />
          ) : (
            <span key={`${item.kind}-${itemIndex}`} className={itemIndex <= index ? 'on' : ''} />
          ))}
        </div>
        <div className="player-body">
          {browsing && !preview && <p className="note">수정 중에는 위 막대를 눌러 단계를 바로 볼 수 있어요. 고객은 영상과 세트를 마쳐야 넘어갑니다.</p>}
          {preview && <p className="note">관리자 미리보기라 위 막대를 눌러 순서를 바로 볼 수 있어요.</p>}
          <p className="step-chip">{index + 1} · {stepLabel(step)}</p>
          {step.kind === 'video' && movement && (
            <>
              <h1>{movement.name}</h1>
              {movement.description.split('\n').filter(Boolean).map((line, lineIndex) => <p className="muted" key={`${lineIndex}-${line}`}>{line}</p>)}
              <VideoGate
                url={movement.videoUrl}
                enforce={!browsing && !practice && !watched.includes(movement.id)}
                onWatched={() => setWatched((current) => current.includes(movement.id) ? current : [...current, movement.id])}
              />
              {hasBreath(movement) ? (
                <>
                  <BreathGuide phases={movement.breath} loop />
                  <p className="note">영상을 보면서 호흡을 같이 따라 해 보세요. 여기서는 세트를 세지 않고 계속 반복돼요. 영상을 끝까지 보면 세트 연습으로 넘어가요.</p>
                </>
              ) : (
                <>
                  <p className="lesson">{movement.practice}</p>
                  <p className="note">영상을 보면서 같이 해 보세요. 영상을 끝까지 보면 다음으로 갈 수 있어요.</p>
                </>
              )}
            </>
          )}
          {step.kind === 'sets' && movement && hasBreath(movement) && (
            <>
              <h1>{movement.name}</h1>
              <p className="lesson">{movement.practice}</p>
              <BreathGuide
                phases={movement.breath}
                sets={movement.breathSets ?? 3}
                onComplete={(done) => {
                  setSetsDone((current) => {
                    const has = current.includes(movement.id)
                    if (done === has) return current
                    return done ? [...current, movement.id] : current.filter((id) => id !== movement.id)
                  })
                }}
              />
              <p className="note">영상 없이 정해진 세트만 해보세요. 세트가 끝나기 전에는 다음으로 갈 수 없어요.</p>
            </>
          )}
          {step.kind === 'proof' && (
            <>
            <div className="care-row">
              <div>
                <h1>오늘도 나를 돌봤어요.</h1>
                <p className="muted">이 시간을 오늘 몸에 남겨 두면 충분해요.</p>
              </div>
              <div className="care-motion" aria-hidden="true">
                <i /><i /><i /><i />
                <b>✓</b>
              </div>
            </div>
            <ProofStep
              template={template}
              note={note}
              count={count}
              photo={photo}
              checked={checked}
              onNote={setNote}
              onCount={setCount}
              onPhoto={setPhoto}
              onChecked={setChecked}
            />
            </>
          )}
          {error && <p className="error">{error}</p>}
        </div>
        <div className="player-dock">
          {index > 0 && (
            <button className="btn-line" type="button" onClick={() => setIndex((value) => Math.max(0, value - 1))}>이전</button>
          )}
          <button
            className="btn-primary"
            type="button"
            disabled={!canNext}
            onClick={() => {
              if (step.kind === 'proof') {
                const result = onDone?.(proofValue(template, { note, count, photo, checked })) ?? { ok: true as const }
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
            {step.kind === 'proof' ? '제출하기' : index === steps.length - 1 && practice ? '연습 마치기' : '다음'}
          </button>
        </div>
      </div>
    </main>
  )
}

function buildSteps(day: ChallengeDay, practice: boolean): Step[] {
  const steps: Step[] = []
  day.movements.forEach((movement, movementIndex) => {
    steps.push({ kind: 'video', index: movementIndex })
    if (hasBreath(movement)) steps.push({ kind: 'sets', index: movementIndex })
  })
  if (!practice) steps.push({ kind: 'proof' })
  return steps
}

function hasBreath(movement: Movement): movement is Movement & { breath: BreathPhase[] } {
  return Boolean(movement.breath?.some((phase) => phase.seconds > 0))
}

function stepLabel(step: Step) {
  if (step.kind === 'video') return '따라 하기'
  if (step.kind === 'sets') return '세트 연습'
  return '오늘의 인증'
}

function resolveTemplate(templates: ProofTemplate[], id: string): ProofTemplate {
  return templates.find((item) => item.id === id) ?? templates[0] ?? {
    id: 'tpl-check',
    name: '확인 체크',
    proof: 'check',
    label: '이 동작을 직접 해봤어요.',
    hint: '',
  }
}

function proofReady(template: ProofTemplate, value: { note: string; count: string; photo: string; checked: boolean }) {
  if (template.proof === 'check') return value.checked
  if (template.proof === 'note') return value.note.trim().length > 0
  if (template.proof === 'count') return Number(value.count) > 0
  return value.photo.startsWith('data:image')
}

function proofValue(template: ProofTemplate, value: { note: string; count: string; photo: string; checked: boolean }) {
  if (template.proof === 'note') return value.note.trim()
  if (template.proof === 'count') return `${Number(value.count)}회`
  if (template.proof === 'photo') return value.photo
  return '확인'
}

function ProofStep({
  template,
  note,
  count,
  photo,
  checked,
  onNote,
  onCount,
  onPhoto,
  onChecked,
}: {
  template: ProofTemplate
  note: string
  count: string
  photo: string
  checked: boolean
  onNote: (value: string) => void
  onCount: (value: string) => void
  onPhoto: (value: string) => void
  onChecked: (value: boolean) => void
}) {
  return (
    <>
      <p className="proof-kicker">{template.name}</p>
      {template.hint && <p className="lesson">{template.hint}</p>}
      {template.proof === 'check' && (
        <label className="check">
          <input type="checkbox" checked={checked} onChange={(event) => onChecked(event.target.checked)} />
          <span>{template.label}</span>
        </label>
      )}
      {template.proof === 'note' && (
        <label className="field">
          <span>{template.label}</span>
          <textarea maxLength={1000} value={note} onChange={(event) => onNote(event.target.value)} placeholder="오늘 몸에서 달라진 점을 적어 보세요." />
          <em className="count-note">{note.length}/1000</em>
        </label>
      )}
      {template.proof === 'count' && (
        <label className="field">
          <span>{template.label}</span>
          <input inputMode="numeric" value={count} onChange={(event) => onCount(event.target.value.replace(/[^\d]/g, ''))} placeholder="예: 6" />
        </label>
      )}
      {template.proof === 'photo' && (
        <label className="field">
          <span>{template.label}</span>
          <input
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              void shrinkImage(file).then(onPhoto).catch(() => onPhoto(''))
            }}
          />
          {photo && <img className="proof-shot" src={photo} alt="인증 사진" />}
        </label>
      )}
    </>
  )
}

function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('image'))
      img.onload = () => {
        const scale = Math.min(1, 960 / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('canvas'))
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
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
