import assert from 'node:assert/strict'
import test from 'node:test'
import { parseMedia } from './media.ts'
import { expectedNotices, mergeNotices, sendLedger } from './notify.ts'
import {
  addDays,
  canEditStart,
  dayAccess,
  defaultDeadline,
  evaluateCoupon,
  normalizePhone,
  startChoices,
  weekOneDone,
  weekOneEnd,
} from './rules.ts'
import type { Coupon, Enrollment, Order, Product, User } from '../types.ts'

test('missed day stays on the unfinished round and pushes the rest', () => {
  const completed = { 1: '2026-11-29' }
  assert.equal(dayAccess({ startDate: '2026-11-29', completed, duration: 14, today: '2026-11-30' }, 2), 'ready')
  assert.equal(dayAccess({ startDate: '2026-11-29', completed, duration: 14, today: '2026-12-03' }, 2), 'ready')
  assert.equal(dayAccess({ startDate: '2026-11-29', completed, duration: 14, today: '2026-12-03' }, 3), 'future')
  const late = { 1: '2026-11-29', 2: '2026-12-03' }
  assert.equal(dayAccess({ startDate: '2026-11-29', completed: late, duration: 14, today: '2026-12-03' }, 3), 'waiting')
  assert.equal(dayAccess({ startDate: '2026-11-29', completed: late, duration: 14, today: '2026-12-04' }, 3), 'ready')
})

test('finished rounds are practice and the same-day next round waits', () => {
  const completed = { 1: '2026-11-29' }
  assert.equal(dayAccess({ startDate: '2026-11-29', completed, duration: 14, today: '2026-11-29' }, 1), 'practice')
  assert.equal(dayAccess({ startDate: '2026-11-29', completed, duration: 14, today: '2026-11-29' }, 2), 'waiting')
})

test('start date must fall inside seven days and cannot be in the past', () => {
  assert.equal(defaultDeadline('2026-11-29'), '2026-12-05')
  assert.deepEqual(startChoices('2026-11-29', '2026-12-05', '2026-11-29')[0], '2026-11-29')
  assert.equal(startChoices('2026-11-29', '2026-12-05', '2026-11-29').at(-1), '2026-12-05')
  assert.deepEqual(startChoices('2026-11-29', '2026-12-05', '2026-12-06'), [])
  assert.equal(canEditStart('2026-12-01', {}, '2026-11-29'), true)
  assert.equal(canEditStart('2026-11-28', {}, '2026-11-29'), false)
  assert.equal(canEditStart('2026-11-29', { 1: '2026-11-29' }, '2026-11-29'), false)
})

test('coupon math and phone normalization', () => {
  const product = { id: 'p1', price: 33000 } as Product
  const coupon = {
    id: 'c1',
    code: 'BREATH10',
    type: 'percent',
    value: 10,
    expiresOn: '2026-12-31',
    maxUses: 0,
    usedCount: 0,
    active: true,
    productIds: [],
  } satisfies Coupon
  const priced = evaluateCoupon(coupon, product, '2026-11-29')
  assert.equal(priced.ok && priced.finalPrice, 29700)
  assert.equal(normalizePhone('+82 10-1234-5678'), '01012345678')
})

test('video urls from youtube, vimeo, and files', () => {
  assert.deepEqual(parseMedia('https://youtu.be/tEmt1Znux58'), { type: 'youtube', id: 'tEmt1Znux58' })
  assert.deepEqual(parseMedia('https://www.youtube.com/watch?v=o-kMJBWk9E0'), { type: 'youtube', id: 'o-kMJBWk9E0' })
  assert.deepEqual(parseMedia('https://vimeo.com/76979871'), { type: 'vimeo', id: '76979871' })
  assert.equal(parseMedia('./samples/short.mp4').type, 'file')
})

test('alimtalk sends the unfinished day again the next morning', () => {
  const user: User = {
    id: 'u1',
    kakaoId: 'sim:01000000000',
    name: '지수',
    phone: '01000000000',
    email: '',
    createdAt: '2026-11-29T09:00',
    consents: { terms: true, privacy: true, advertising: true, agreedAt: '2026-11-29T09:00' },
  }
  const product: Product = {
    id: 'p-breath',
    slug: 'breath-14',
    title: '14일 호흡',
    quote: '',
    subtitle: '',
    description: '',
    category: '호흡',
    emoji: '🌬️',
    accent: '#fff',
    imageUrl: '',
    price: 33000,
    compareAt: null,
    status: 'published',
    tags: [],
    updatedAt: '2026-11-29T09:00',
    days: [
      { day: 1, title: '첫째', summary: '', templateId: 'tpl-check', movements: [] },
      { day: 2, title: '둘째', summary: '', templateId: 'tpl-note', movements: [] },
    ],
  }
  const order: Order = {
    id: 'o1',
    no: 'BL-00001',
    userId: 'u1',
    productId: 'p-breath',
    couponCode: '',
    amount: 33000,
    discount: 0,
    status: 'paid',
    method: 'demo',
    purchasedOn: '2026-11-29',
    createdAt: '2026-11-29T09:00',
  }
  const enrollment: Enrollment = {
    id: 'e1',
    userId: 'u1',
    productId: 'p-breath',
    orderId: 'o1',
    purchasedOn: '2026-11-29',
    startDeadline: '2026-12-05',
    startDate: '2026-11-29',
    notifyTime: '08:00',
    completed: { 1: '2026-11-29' },
    createdAt: '2026-11-29T09:00',
  }
  const base = {
    minutes: 9 * 60,
    users: [user],
    products: [product],
    orders: [order],
    enrollments: [enrollment],
    dailyTemplate: '{name} {day}일차',
    remindTemplate: '',
    doneTemplate: '',
    buttonLabel: '오늘 시작하기',
  }
  const waiting = expectedNotices({ ...base, today: '2026-11-29' })
  assert.equal(waiting.length, 0)
  const catchup = expectedNotices({ ...base, today: '2026-11-30' })
  assert.equal(catchup.length, 1)
  assert.equal(catchup[0]?.day, 2)
  assert.match(catchup[0]?.body ?? '', /2일차/)
  const again = expectedNotices({ ...base, today: '2026-12-02' })
  assert.equal(again[0]?.day, 2)
  const merged = mergeNotices(catchup, catchup)
  assert.equal(merged.length, 1)
  assert.equal(addDays('2026-11-29', 1), '2026-11-30')
})

test('send ledger keeps read state and marks mornings that never went out', () => {
  const user: User = {
    id: 'u1',
    kakaoId: 'sim:01000000000',
    name: '지수',
    phone: '01000000000',
    email: '',
    createdAt: '2026-11-29T09:00',
    consents: { terms: true, privacy: true, advertising: true, agreedAt: '2026-11-29T09:00' },
  }
  const product = {
    id: 'p-breath',
    title: '14일 호흡',
    days: [
      { day: 1, title: '첫째', summary: '', templateId: 'tpl-check', movements: [] },
      { day: 2, title: '둘째', summary: '', templateId: 'tpl-note', movements: [] },
    ],
  } as Product
  const order: Order = {
    id: 'o1',
    no: 'BL-00001',
    userId: 'u1',
    productId: 'p-breath',
    couponCode: '',
    amount: 33000,
    discount: 0,
    status: 'paid',
    method: 'demo',
    purchasedOn: '2026-11-29',
    createdAt: '2026-11-29T09:00',
  }
  const enrollment: Enrollment = {
    id: 'e1',
    userId: 'u1',
    productId: 'p-breath',
    orderId: 'o1',
    purchasedOn: '2026-11-29',
    startDeadline: '2026-12-05',
    startDate: '2026-11-29',
    notifyTime: '08:00',
    completed: { 1: '2026-11-29' },
    createdAt: '2026-11-29T09:00',
  }
  const input = {
    today: '2026-11-30',
    minutes: 9 * 60,
    users: [user],
    products: [product],
    orders: [order],
    enrollments: [enrollment],
    dailyTemplate: '{name} {day}일차',
    remindTemplate: '',
    doneTemplate: '끝',
    buttonLabel: '오늘 시작하기',
  }
  const sent = expectedNotices(input)[0]
  assert.ok(sent)
  const kept = sendLedger(input, [{ ...sent, read: true }])
  assert.equal(kept.filter((row) => row.id === sent.id && row.status === 'read').length, 1)
  assert.equal(kept.some((row) => row.id === 'daily_e1_2026-11-29' && row.status === 'missed' && row.day === 1), true)
  assert.equal(kept.filter((row) => row.id === sent.id).length, 1)

  const early = sendLedger({ ...input, minutes: 7 * 60 }, [])
  assert.equal(early.find((row) => row.id === sent.id)?.status, 'scheduled')
  assert.equal(early.find((row) => row.id === 'daily_e1_2026-11-29')?.status, 'missed')

  const morning = sendLedger({ ...input, today: '2026-11-29', minutes: 9 * 60, enrollments: [{ ...enrollment, completed: {} }] }, [])
  assert.deepEqual(morning.map((row) => row.day), [1])
})

test('week one is the first seven days, or the whole challenge when it is shorter', () => {
  assert.equal(weekOneEnd(14), 7)
  assert.equal(weekOneEnd(7), 7)
  assert.equal(weekOneEnd(5), 5)
  assert.equal(weekOneDone({ 1: 'a', 2: 'a', 3: 'a', 4: 'a', 5: 'a', 6: 'a' }, 14), false)
  assert.equal(weekOneDone({ 1: 'a', 2: 'a', 3: 'a', 4: 'a', 5: 'a', 6: 'a', 7: 'a' }, 14), true)
  assert.equal(weekOneDone({ 1: 'a', 2: 'a', 3: 'a', 4: 'a', 5: 'a' }, 5), true)
})
