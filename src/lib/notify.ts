import type { Enrollment, Notice, Order, Product, User } from '../types.ts'
import { addDays, dayAccess, enrollmentCompleted, fillTemplate, nextIncompleteDay, openEnrollment, parseHM } from './rules.ts'

export interface NoticeInput {
  today: string
  minutes: number
  users: User[]
  products: Product[]
  orders: Order[]
  enrollments: Enrollment[]
  dailyTemplate: string
  remindTemplate: string
  doneTemplate: string
  buttonLabel: string
}

export function expectedNotices(input: NoticeInput): Notice[] {
  const notices: Notice[] = []
  for (const enrollment of input.enrollments) {
    const order = input.orders.find((item) => item.id === enrollment.orderId)
    const product = input.products.find((item) => item.id === enrollment.productId)
    const user = input.users.find((item) => item.id === enrollment.userId)
    if (!order || !product || !user || order.status !== 'paid') continue

    const duration = product.days.length
    const map = enrollmentCompleted(enrollment)
    const phase = openEnrollment(enrollment, duration, input.today, order.status)
    const timeOk = input.minutes >= parseHM(enrollment.notifyTime || '08:00')
    const vars = {
      name: user.name,
      product: product.title,
      day: '',
      title: '',
      time: enrollment.notifyTime,
      deadline: enrollment.startDeadline,
    }

    if (!enrollment.startDate) {
      if (input.today <= enrollment.startDeadline && timeOk) {
        notices.push({
          id: `remind_${enrollment.id}_${input.today}`,
          userId: user.id,
          enrollmentId: enrollment.id,
          kind: 'remind-start',
          day: null,
          title: '시작일을 정해 주세요',
          body: fillTemplate(input.remindTemplate, vars).trim(),
          buttonLabel: '시작일 정하기',
          href: `#/start/${enrollment.id}`,
          createdAt: `${input.today}T${enrollment.notifyTime}`,
          read: false,
        })
      }
      continue
    }

    if (phase === 'completed') {
      const doneOn = Object.values(map).sort().at(-1) ?? input.today
      notices.push({
        id: `done_${enrollment.id}`,
        userId: user.id,
        enrollmentId: enrollment.id,
        kind: 'done',
        day: duration,
        title: '챌린지를 모두 마쳤어요',
        body: fillTemplate(input.doneTemplate, { ...vars, day: String(duration) }).trim(),
        buttonLabel: '연습 바구니 열기',
        href: `#/basket/${enrollment.id}`,
        createdAt: `${doneOn}T${enrollment.notifyTime}`,
        read: false,
      })
      continue
    }

    const next = nextIncompleteDay(map, duration)
    if (next == null || !timeOk) continue
    const access = dayAccess(
      { startDate: enrollment.startDate, completed: map, duration, today: input.today },
      next,
    )
    if (access !== 'ready') continue
    const dayMeta = product.days[next - 1]
    const dailyVars = { ...vars, day: String(next), title: dayMeta?.title ?? '' }
    notices.push({
      id: `daily_${enrollment.id}_${input.today}`,
      userId: user.id,
      enrollmentId: enrollment.id,
      kind: 'daily',
      day: next,
      title: `${product.title} ${next}일차`,
      body: fillTemplate(input.dailyTemplate, dailyVars).trim(),
      buttonLabel: input.buttonLabel || '오늘 시작하기',
      href: `#/go/${enrollment.id}`,
      createdAt: `${input.today}T${enrollment.notifyTime}`,
      read: false,
    })
  }
  return notices
}

export type SendStatus = 'read' | 'unread' | 'missed' | 'scheduled'

export interface SendRecord {
  id: string
  userId: string
  enrollmentId: string
  kind: Notice['kind']
  day: number | null
  title: string
  body: string
  at: string
  status: SendStatus
}

const SEND_LOOKBACK = 120

function beforeDay(enrollment: Enrollment, day: string): Enrollment {
  const completed: Record<string, string> = {}
  for (const [key, value] of Object.entries(enrollment.completed)) {
    if (value && value < day) completed[key] = value
  }
  return { ...enrollment, completed }
}

export function sendLedger(input: NoticeInput, existing: Notice[]): SendRecord[] {
  const records: SendRecord[] = existing.map((notice) => ({
    id: notice.id,
    userId: notice.userId,
    enrollmentId: notice.enrollmentId,
    kind: notice.kind,
    day: notice.day,
    title: notice.title,
    body: notice.body,
    at: notice.createdAt,
    status: notice.read ? 'read' : 'unread',
  }))
  const known = new Set(existing.map((notice) => notice.id))
  const earliest = addDays(input.today, -(SEND_LOOKBACK - 1))

  for (const enrollment of input.enrollments) {
    const order = input.orders.find((item) => item.id === enrollment.orderId)
    if (!order || order.status !== 'paid') continue
    const purchased = order.purchasedOn || order.createdAt.slice(0, 10)
    let cursor = enrollment.startDate ?? purchased
    if (cursor < earliest) cursor = earliest
    const notifyAt = parseHM(enrollment.notifyTime || '08:00')
    while (cursor <= input.today) {
      const expected = expectedNotices({
        ...input,
        today: cursor,
        minutes: 24 * 60,
        enrollments: [beforeDay(enrollment, cursor)],
      }).filter((notice) => notice.kind !== 'done')
      const scheduled = cursor === input.today && input.minutes < notifyAt
      for (const notice of expected) {
        if (known.has(notice.id)) continue
        known.add(notice.id)
        records.push({
          id: notice.id,
          userId: notice.userId,
          enrollmentId: notice.enrollmentId,
          kind: notice.kind,
          day: notice.day,
          title: notice.title,
          body: notice.body,
          at: notice.createdAt,
          status: scheduled ? 'scheduled' : 'missed',
        })
      }
      cursor = addDays(cursor, 1)
    }
  }

  for (const notice of expectedNotices({ ...input, minutes: 24 * 60 })) {
    if (notice.kind !== 'done' || known.has(notice.id)) continue
    known.add(notice.id)
    records.push({
      id: notice.id,
      userId: notice.userId,
      enrollmentId: notice.enrollmentId,
      kind: notice.kind,
      day: notice.day,
      title: notice.title,
      body: notice.body,
      at: notice.createdAt,
      status: 'missed',
    })
  }

  return records.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

export function mergeNotices(existing: Notice[], incoming: Notice[]): Notice[] {
  const byId = new Map(existing.map((notice) => [notice.id, notice]))
  let changed = false
  for (const notice of incoming) {
    if (!byId.has(notice.id)) {
      byId.set(notice.id, notice)
      changed = true
    }
  }
  if (!changed) return existing
  return [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
}
