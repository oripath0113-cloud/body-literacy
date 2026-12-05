import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { BreathKind, BreathPhase } from '../types'

const LABEL: Record<BreathKind, string> = { in: '들숨', hold: '정지', out: '날숨' }
const ARC = { cx: 160, cy: 118, r: 96 }

export function BreathGuide({
  phases,
  sets = 1,
  loop = false,
  onComplete,
}: {
  phases: BreathPhase[]
  sets?: number
  loop?: boolean
  onComplete?: (done: boolean) => void
}) {
  const program = phases.filter((phase) => phase.seconds > 0)
  const cycleLength = program.reduce((sum, phase) => sum + phase.seconds, 0)
  const rounds = loop ? 1 : Math.max(1, Math.round(sets) || 1)
  const key = `${program.map((phase) => `${phase.kind}:${phase.seconds}:${beatCount(phase)}`).join('|')}@${loop ? 'loop' : rounds}`
  const programRef = useRef(program)
  programRef.current = program
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete
  const svg = useRef<SVGSVGElement>(null)
  const live = useRef({ beat: 0, local: 0 })
  const [run, setRun] = useState(0)
  const [done, setDone] = useState(false)
  const [round, setRound] = useState(1)
  const [phaseIndex, setPhaseIndex] = useState(0)
  const [left, setLeft] = useState(program[0]?.seconds ?? 0)
  const [beat, setBeat] = useState(0)

  useEffect(() => {
    const cycle = programRef.current
    const length = cycle.reduce((sum, phase) => sum + phase.seconds, 0)
    if (length <= 0) return
    let frame = 0

    const paint = (inCycle: number, roundIndex: number) => {
      const spot = place(cycle, Math.min(inCycle, Math.max(length - 0.001, 0)))
      live.current = { beat: spot.beat, local: spot.local }
      applyMeters(svg.current, live.current)
      if (!loop) setRound(roundIndex + 1)
      setPhaseIndex((current) => current === spot.index ? current : spot.index)
      setBeat((current) => current === spot.beat ? current : spot.beat)
      setLeft((current) => {
        const next = Math.max(1, Math.ceil(spot.beatLeft))
        return current === next ? current : next
      })
    }

    if (!loop) onCompleteRef.current?.(false)
    const total = length * rounds
    const start = performance.now()
    const tick = (time: number) => {
      const elapsed = (time - start) / 1000
      if (!loop && elapsed >= total) {
        paint(Math.max(length - 0.001, 0), rounds - 1)
        setDone(true)
        onCompleteRef.current?.(true)
        return
      }
      if (loop) paint(elapsed % length, 0)
      else {
        const roundIndex = Math.min(rounds - 1, Math.floor(elapsed / length))
        paint(elapsed - roundIndex * length, roundIndex)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [key, rounds, run, loop])

  useLayoutEffect(() => {
    applyMeters(svg.current, done ? { beat: 8, local: 1 } : live.current)
  })

  if (cycleLength <= 0) return null
  const phase = program[phaseIndex] ?? program[0]
  const cuts = done ? 1 : beatCount(phase)
  const cue = done ? `${rounds}세트를 마쳤어요` : cueText(phase, beat, beatCount(phase))
  const arcs = gaugeArcs(cuts)

  return (
    <div className={`breath ${done ? 'is-done' : `is-${phase.kind}`}`}>
      <div className="breath-gauge">
        <svg ref={svg} className="breath-ring" viewBox="0 0 320 132" role="img" aria-label={ariaLabel(cue, left, round, rounds, loop, done)}>
          {arcs.map((arc, index) => (
            <g key={`${cuts}-${index}`}>
              <path className="breath-track" d={arc} />
              <path className="breath-meter" d={arc} pathLength={1} />
            </g>
          ))}
        </svg>
        {!done && (
          <p className="breath-time"><strong>{left}</strong><span>초</span></p>
        )}
      </div>
      <p className={`breath-phase ${done ? 'is-rest' : cue.includes(' ') ? 'is-cue' : ''}`}>
        <span>{cue}</span>
      </p>
      {!loop && <div className="breath-badge"><b>{round}</b><span>/</span><b>{rounds}</b><em>세트</em></div>}
      <p className="breath-method">
        {program.map((item, index) => (
          <span key={`${item.kind}-${index}`} className={!done && index === phaseIndex ? 'on' : ''}>{methodText(item)}</span>
        ))}
      </p>
      {done && (
        <button className="btn-line breath-replay" type="button" onClick={() => { setDone(false); setRound(1); setPhaseIndex(0); setBeat(0); setLeft(program[0]?.seconds ?? 0); live.current = { beat: 0, local: 0 }; setRun((current) => current + 1) }}>다시 하기</button>
      )}
    </div>
  )
}

function applyMeters(root: SVGSVGElement | null, spot: { beat: number; local: number }) {
  root?.querySelectorAll<SVGPathElement>('.breath-meter').forEach((node, index) => {
    const amount = index < spot.beat ? 1 : index === spot.beat ? Math.min(1, Math.max(0, spot.local)) : 0
    node.setAttribute('stroke-dasharray', `${amount} 1`)
  })
}

function beatCount(phase: BreathPhase) {
  if (phase.kind === 'hold') return 1
  const count = Math.round(Number(phase.beats) || 1)
  if (!Number.isFinite(count)) return 1
  return Math.min(8, Math.max(1, count))
}

function cueText(phase: BreathPhase, beat: number, cuts: number) {
  if (cuts <= 1) return LABEL[phase.kind]
  const name = phase.kind === 'out' ? '날숨' : '들숨'
  if (cuts === 2) return beat === 0 ? `첫 ${name}` : '한 번 더'
  return `${beat + 1}번째 ${name}`
}

function methodText(phase: BreathPhase) {
  const count = beatCount(phase)
  return count > 1 ? `${LABEL[phase.kind]} ${phase.seconds} · ${count}번` : `${LABEL[phase.kind]} ${phase.seconds}`
}

function gaugeArcs(total: number) {
  const gap = total > 1 ? 0.42 : 0
  const sweep = (Math.PI - gap * (total - 1)) / total
  const arcs: string[] = []
  let cursor = Math.PI
  for (let index = 0; index < total; index += 1) {
    arcs.push(arcPath(cursor, cursor - sweep))
    cursor -= sweep + gap
  }
  return arcs
}

function arcPath(start: number, end: number) {
  const { cx, cy, r } = ARC
  const at = (angle: number) => `${(cx + Math.cos(angle) * r).toFixed(2)} ${(cy - Math.sin(angle) * r).toFixed(2)}`
  const large = start - end > Math.PI ? 1 : 0
  return `M ${at(start)} A ${r} ${r} 0 ${large} 1 ${at(end)}`
}

function ariaLabel(cue: string, left: number, round: number, rounds: number, loop: boolean, done: boolean) {
  if (done) return cue
  const placeLabel = loop ? '' : `${round}세트 중 ${rounds}세트, `
  return `${placeLabel}${cue} ${left}초`
}

function place(program: BreathPhase[], elapsed: number) {
  let cursor = 0
  for (let index = 0; index < program.length; index += 1) {
    const phase = program[index]
    const into = elapsed - cursor
    if (elapsed <= cursor + phase.seconds || index === program.length - 1) {
      const beats = beatCount(phase)
      const ratio = phase.seconds > 0 ? Math.min(0.999, Math.max(0, into / phase.seconds)) : 0
      const beat = beats <= 1 ? 0 : Math.min(beats - 1, Math.floor(ratio * beats))
      const span = phase.seconds / beats
      const intoBeat = into - beat * span
      return {
        index,
        beat,
        local: beats <= 1 ? ratio : Math.min(0.999, Math.max(0, intoBeat / span)),
        beatLeft: Math.max(0, span - intoBeat),
      }
    }
    cursor += phase.seconds
  }
  return { index: 0, beat: 0, local: 0, beatLeft: program[0]?.seconds ?? 0 }
}
