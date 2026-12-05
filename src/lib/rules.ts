import type { Coupon, Enrollment, Product } from '../types'

export type DayAccess = 'invalid' | 'practice' | 'future' | 'needs-start' | 'waiting' | 'ready'

export function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function todayLocal(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function stampLocal(d = new Date()): string {
  return `${todayLocal(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function addDays(iso: string, n: number): string {
  const [y, m, day] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, day)
  dt.setDate(dt.getDate() + n)
  return todayLocal(dt)
}

export function completedMap(completed: Record<string, string>): Record<number, string> {
  const out: Record<number, string> = {}
  for (const [key, value] of Object.entries(completed)) {
    const day = Number(key)
    if (Number.isFinite(day) && value) out[day] = value
  }
  return out
}

export function nextIncompleteDay(completed: Record<number, string>, duration: number): number | null {
  for (let day = 1; day <= duration; day += 1) {
    if (!completed[day]) return day
  }
  return null
}

export function dueDate(startDate: string | null, completed: Record<number, string>, day: number): string | null {
  if (!startDate || day < 1) return null
  if (day === 1) return startDate
  const prev = completed[day - 1]
  if (!prev) return null
  return addDays(prev, 1)
}

export function dayAccess(
  input: { startDate: string | null; completed: Record<number, string>; duration: number; today: string },
  day: number,
): DayAccess {
  if (day < 1 || day > input.duration) return 'invalid'
  if (input.completed[day]) return 'practice'
  const next = nextIncompleteDay(input.completed, input.duration)
  if (next !== day) return 'future'
  if (!input.startDate) return 'needs-start'
  const due = dueDate(input.startDate, input.completed, day)
  if (!due) return 'future'
  if (input.today < due) return 'waiting'
  return 'ready'
}

export function startChoices(purchaseOn: string, deadline: string, today: string): string[] {
  let cursor = today > purchaseOn ? today : purchaseOn
  const out: string[] = []
  while (cursor <= deadline && out.length < 31) {
    out.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return out
}

export function canEditStart(startDate: string | null, completed: Record<number, string>, today: string): boolean {
  if (completed[1]) return false
  if (startDate && startDate < today) return false
  return true
}

export function defaultDeadline(purchaseOn: string): string {
  return addDays(purchaseOn, 6)
}

export function normalizePhone(input: string): string {
  let digits = input.replace(/[^\d]/g, '')
  if (digits.startsWith('82')) digits = `0${digits.slice(2)}`
  return digits
}

export function phoneOk(digits: string): boolean {
  return /^01\d{8,9}$/.test(digits)
}

export function formatPhone(digits: string): string {
  if (digits.length === 11) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
  if (digits.length === 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
  return digits
}

export const feedbackFee = 5000

export function won(amount: number): string {
  return `${amount.toLocaleString('ko-KR')}원`
}

export function koDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const week = '일월화수목금토'[dt.getDay()]
  return `${m}월 ${d}일 (${week})`
}

export function parseHM(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 8 * 60
  return h * 60 + m
}

export function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
}

export function priceOf(product: Product, discount: number): number {
  return Math.max(0, product.price - discount)
}

export function evaluateCoupon(
  coupon: Coupon | undefined,
  product: Product,
  today: string,
): { ok: true; discount: number; finalPrice: number } | { ok: false; error: string } {
  if (!coupon) return { ok: false, error: '없는 쿠폰이에요.' }
  if (!coupon.active) return { ok: false, error: '멈춘 쿠폰이에요.' }
  if (coupon.expiresOn < today) return { ok: false, error: '기간이 지난 쿠폰이에요.' }
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return { ok: false, error: '선착순이 끝났어요.' }
  if (coupon.productIds.length > 0 && !coupon.productIds.includes(product.id)) {
    return { ok: false, error: '이 챌린지에는 쓸 수 없는 쿠폰이에요.' }
  }
  let discount = coupon.type === 'percent' ? Math.floor((product.price * coupon.value) / 100) : coupon.value
  if (discount < 0) discount = 0
  if (discount > product.price) discount = product.price
  return { ok: true, discount, finalPrice: product.price - discount }
}

export function findCoupon(coupons: Coupon[], code: string): Coupon | undefined {
  const key = code.trim().toLowerCase()
  if (!key) return undefined
  return coupons.find((coupon) => coupon.code.toLowerCase() === key)
}

export function enrollmentCompleted(enrollment: Enrollment): Record<number, string> {
  return completedMap(enrollment.completed)
}

export function weekOneEnd(duration: number) {
  if (duration < 1) return 0
  return Math.min(7, duration)
}

export function weekOneDone(completed: Record<number, string>, duration: number) {
  const end = weekOneEnd(duration)
  if (end < 1) return false
  for (let day = 1; day <= end; day += 1) {
    if (!completed[day]) return false
  }
  return true
}

export function openEnrollment(
  enrollment: Enrollment,
  duration: number,
  today: string,
  orderStatus: 'paid' | 'refunded',
): 'refunded' | 'completed' | 'needs-start' | 'waiting' | 'active' {
  if (orderStatus === 'refunded') return 'refunded'
  const map = enrollmentCompleted(enrollment)
  if (duration > 0 && nextIncompleteDay(map, duration) == null) return 'completed'
  if (!enrollment.startDate) return 'needs-start'
  const next = nextIncompleteDay(map, duration)
  if (next == null) return 'completed'
  const access = dayAccess(
    { startDate: enrollment.startDate, completed: map, duration, today },
    next,
  )
  if (access === 'waiting' || access === 'needs-start') return 'waiting'
  return 'active'
}
