import type { Enrollment, Notice, Order, Product, User } from '../types.ts'
import { dayAccess, enrollmentCompleted, fillTemplate, nextIncompleteDay, openEnrollment, parseHM } from './rules.ts'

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
