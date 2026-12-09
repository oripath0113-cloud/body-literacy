import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createSeed } from './data/seed'
import { api, loginAdmin } from './lib/api'
import { expectedNotices, mergeNotices, type NoticeInput } from './lib/notify'
import {
  addDays,
  canEditStart,
  dayAccess,
  defaultDeadline,
  enrollmentCompleted,
  evaluateCoupon,
  feedbackFee,
  findCoupon,
  nextIncompleteDay,
  normalizePhone,
  phoneOk,
  stampLocal,
  startChoices,
  todayLocal,
  weekOneDone,
  weekOneEnd,
} from './lib/rules'
import type { BreathPhase, BusinessProfile, Coupon, DB, Enrollment, Lead, Order, Product, ProofTemplate, User } from './types'

const KEY = 'bodyliteracy.db.v1'

export interface ProfileInput {
  kakaoId: string
  name: string
  phone: string
  email: string
}

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string }

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}_${rand}${Date.now().toString(36).slice(-3)}`
}

function loadDB(): DB {
  if (typeof localStorage === 'undefined') return createSeed()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return createSeed()
    const parsed = JSON.parse(raw) as DB
    if (parsed?.version === 1 && parsed.content?.products && parsed.settings) return hydrateProducts(parsed)
  } catch {
    /* 손상된 저장값은 샘플로 되돌립니다. */
  }
  return createSeed()
}

function mergeBreath(current: BreathPhase[] | undefined, fresh: BreathPhase[] | undefined) {
  if (!Array.isArray(current)) return fresh
  if (!fresh || current.length !== fresh.length) return current
  return current.map((phase, index) => {
    const seed = fresh[index]
    if (!seed || phase.kind !== seed.kind || phase.seconds !== seed.seconds) return phase
    if (phase.beats == null && seed.beats != null) return { ...phase, beats: seed.beats }
    return phase
  })
}

function mergeBusiness(seeded: BusinessProfile, stored: BusinessProfile | undefined): BusinessProfile {
  const next = { ...seeded }
  if (!stored) return next
  for (const key of Object.keys(next) as (keyof BusinessProfile)[]) {
    const value = stored[key]?.trim()
    if (value) next[key] = value
  }
  return next
}

function hydrateProducts(db: DB): DB {
  const seeded = createSeed()
  const known = new Set((db.content.templates ?? []).map((item) => item.id))
  for (const template of seeded.content.templates) {
    if (!known.has(template.id)) {
      db.content.templates = [...(db.content.templates ?? []), template]
      known.add(template.id)
    }
  }
  if (!db.content.templates?.length) db.content.templates = seeded.content.templates
  const fallback = db.content.templates[0]?.id ?? 'tpl-check'
  db.content.products = db.content.products.map((product) => {
    const fresh = seeded.content.products.find((item) => item.id === product.id)
    if (!fresh) {
      return {
        ...product,
        imageUrl: product.imageUrl ?? '',
        days: product.days.map((day) => ({ ...day, templateId: known.has(day.templateId) ? day.templateId : fallback })),
      }
    }
    const staleTitle = [
      '하이힐을 신은 날을 위한 10일 붓기',
      '책상 앞에서 굳은 어깨 7일',
    ]
    const staleQuote = [
      '숨이 얕아지면, 문장도 시선도 끊깁니다.',
      '신은 시간은 길어지고, 발목이 먼저 지칩니다.',
      '고개는 화면 쪽으로, 어깨는 귀 쪽으로.',
    ]
    const staleCardSubtitle = [
      '종아리, 발목, 발바닥을 비우는 순환 챌린지',
      '퇴근 후 목과 어깨를 제자리에 두는 짧은 챌린지',
    ]
    return {
      ...product,
      imageUrl: product.imageUrl || fresh.imageUrl,
      title: staleTitle.includes(product.title) ? fresh.title : product.title,
      quote: staleQuote.includes(product.quote) ? fresh.quote : product.quote,
      subtitle: staleCardSubtitle.includes(product.subtitle) ? fresh.subtitle : product.subtitle,
      headline: product.headline || fresh.headline,
      description: product.description === '문제가 안 풀릴 때 숨부터 짧아지는 사람을 위한 챌린지입니다. 매일 하나의 호흡을 영상으로 끝까지 보고, 설명대로 혼자 따라 한 뒤 그날의 몸을 한 줄로 남깁니다.'
        ? fresh.description
        : product.description,
      tags: product.id === fresh.id && (product.tags.join() === '집중,수험,호흡' || product.tags.join() === '붓기,발목,순환') ? fresh.tags : product.tags,
      days: (product.id === 'p-breath' && product.days[0]?.title === '네 박자로 숨 고르기' ? fresh.days : product.days).map((day, index) => {
        const freshDay = fresh.days[index]
        return {
          ...day,
          templateId: known.has(day.templateId) ? day.templateId : freshDay?.templateId ?? fallback,
          keyword: day.keyword?.trim() || freshDay?.keyword,
          section: day.section || freshDay?.section,
          detail: day.detail || freshDay?.detail,
          movements: day.movements.map((movement, movementIndex) => {
            const freshMovement = freshDay?.movements.find((item) => item.id === movement.id) ?? freshDay?.movements[movementIndex]
            return {
              ...movement,
              breath: mergeBreath(movement.breath, freshMovement?.breath),
              breathSets: typeof movement.breathSets === 'number' ? movement.breathSets : freshMovement?.breathSets,
            }
          }),
        }
      }),
    }
  })
  const staleHero = [
    '몸이 하는 말을\n이제 알아듣습니다.',
    '오늘의 운동이\n몸을 조금씩 바꿉니다.',
  ]
  if (db.content.site.banner === '매일 하나의 운동이 카톡으로 도착합니다') {
    db.content.site.banner = seeded.content.site.banner
  }
  if (db.content.site.heroEyebrow === '운동으로 조금씩 바뀌는 하루') {
    db.content.site.heroEyebrow = seeded.content.site.heroEyebrow
  }
  if (db.content.site.heroTitle === '변화는 스스로 만들어가지만,\n그 과정까지 혼자일 필요는 없습니다.') {
    db.content.site.heroTitle = seeded.content.site.heroTitle
  }
  const staleSubtitle = [
    '다들 이번엔 진짜 해 보려고 시작합니다. 그런데 대부분 안 해도 아무 일 없으니까 얼마 안 가 멈추곤 합니다. 그래서 바디문해력은 매일 카톡으로 오늘 할 운동을 먼저 보냅니다.',
    '다들 이번엔 진짜 해 보려고 시작합니다. 그런데 대부분 얼마 안 가 멈추게 됩니다. 그 고비를 혼자 넘지 않도록, 오늘 할 운동을 매일 카톡으로 챙겨 드립니다.',
    '다들 이번엔 진짜 해 보려고 시작합니다. 그런데 대부분 얼마 안 가 멈추게 됩니다.\n그 고비를 혼자 넘지 않도록, 오늘 할 운동을 매일 카톡으로 챙겨 드립니다.',
    '다들 이번엔 진짜 해 보려고 시작합니다. 그런데 혼자서는 얼마 안 가 멈추게 됩니다. 그 고비를 혼자 넘지 않도록, 오늘 할 운동을 매일 카톡으로 챙겨 드립니다.',
    '다들 이번엔 진짜 해 보려고 시작하죠. 그런데 혼자선 얼마 안 가 멈추게 돼요. 그래서 오늘 할 운동을 매일 카톡으로 챙겨 드려요.',
    '매일 전달되는 운동 영상과 실천 인증을 통해 당신의 일상에 함께합니다. 작은 움직임부터 시작해 자신의 몸을 이해하고, 돌보는 일이 자연스러운 일상이 될 수 있도록 돕습니다.',
  ]
  if (staleSubtitle.includes(db.content.site.heroSubtitle)) {
    db.content.site.heroSubtitle = seeded.content.site.heroSubtitle
  }
  if (db.content.site.heroLead === '당신의 작은 실천에 함께하는, 바디문해력') {
    db.content.site.heroLead = ''
  }
  const staleRefund = '1일차를 시작하기 전이라면 운영 관리자에서 환불 처리할 수 있습니다. 실제 카드 취소는 결제 대행을 연결한 뒤 적용됩니다. 지금은 데모 결제입니다.'
  for (const faq of db.content.site.faqs ?? []) {
    if (faq.q === '환불은 어떻게 되나요?' && faq.a === staleRefund) {
      faq.a = seeded.content.site.faqs.find((item) => item.q === faq.q)?.a ?? faq.a
    }
  }
  if (db.content.site.heroLead == null || staleHero.includes(db.content.site.heroTitle)) {
    db.content.site = {
      ...seeded.content.site,
      contactEmail: db.content.site.contactEmail,
      kakaoChannel: db.content.site.kakaoChannel,
      business: mergeBusiness(seeded.content.site.business, db.content.site.business),
      faqs: db.content.site.faqs?.length ? db.content.site.faqs : seeded.content.site.faqs,
    }
  }
  db.content.site.business = mergeBusiness(seeded.content.site.business, db.content.site.business)
  collectWeekComments(db)
  return db
}

function collectWeekComments(db: DB) {
  if (!Array.isArray(db.weekComments)) db.weekComments = []
  for (const enrollment of db.enrollments) {
    const product = db.content.products.find((item) => item.id === enrollment.productId)
    if (!product) continue
    const map = enrollmentCompleted(enrollment)
    if (!weekOneDone(map, product.days.length)) continue
    if (db.weekComments.some((item) => item.enrollmentId === enrollment.id && item.week === 1)) continue
    const throughDay = weekOneEnd(product.days.length)
    db.weekComments.push({
      id: uid('w'),
      enrollmentId: enrollment.id,
      userId: enrollment.userId,
      productId: enrollment.productId,
      week: 1,
      throughDay,
      completedOn: map[throughDay] ?? '',
      comment: '',
      commentedAt: null,
      createdAt: map[throughDay] ? `${map[throughDay]}T12:00` : stampLocal(),
    })
  }
}

function noticeInput(db: DB, today: string, minutes: number): NoticeInput {
  return {
    today,
    minutes,
    users: db.users,
    products: db.content.products,
    orders: db.orders,
    enrollments: db.enrollments,
    dailyTemplate: db.settings.dailyTemplate,
    remindTemplate: db.settings.remindTemplate,
    doneTemplate: db.settings.doneTemplate,
    buttonLabel: db.settings.buttonLabel,
  }
}

function upsertById<T extends { id: string }>(list: T[], incoming: T[], merge: (local: T, remote: T) => T) {
  for (const item of incoming) {
    const index = list.findIndex((entry) => entry.id === item.id)
    if (index < 0) list.push(item)
    else list[index] = merge(list[index], item)
  }
}

function clock(db: DB): { today: string; minutes: number } {
  const real = todayLocal()
  if (db.settings.simulatedToday && db.settings.simulatedToday !== real) {
    return { today: db.settings.simulatedToday, minutes: 23 * 60 + 59 }
  }
  const now = new Date()
  return { today: db.settings.simulatedToday || real, minutes: now.getHours() * 60 + now.getMinutes() }
}

interface StoreValue {
  db: DB
  today: string
  user: User | null
  authOpen: boolean
  authNext: string
  openAuth: (next?: string) => void
  closeAuth: () => void
  signup: (profile: ProfileInput, consents: { terms: boolean; privacy: boolean; advertising: boolean }) => Result<{ userId: string }>
  loginExisting: (profile: ProfileInput) => Result<{ userId: string }>
  logout: () => void
  enterDemo: () => void
  purchase: (productId: string, couponCode?: string, feedback?: boolean) => Result<{ enrollmentId: string }>
  adoptUser: (user: User) => void
  adoptPurchase: (order: Order, enrollment: Enrollment) => void
  quoteCoupon: (productId: string, code: string) => Result<{ discount: number; finalPrice: number }>
  setSchedule: (enrollmentId: string, startDate: string, notifyTime: string) => Result
  setNotifyTime: (enrollmentId: string, notifyTime: string) => Result
  completeDay: (enrollmentId: string, day: number, note: string) => Result
  saveWeekComment: (id: string, comment: string) => Result
  addLead: (lead: Omit<Lead, 'id' | 'createdAt' | 'phone'> & { phone: string }) => Result
  markNoticeRead: (id: string) => void
  markEnrollmentRead: (enrollmentId: string) => void
  adminLogin: () => Result
  adminLogout: () => void
  saveProduct: (product: Product) => Result
  deleteProduct: (id: string) => Result
  saveCoupon: (coupon: Coupon) => Result
  deleteCoupon: (id: string) => Result
  saveTemplate: (template: ProofTemplate) => Result
  deleteTemplate: (id: string) => Result
  saveSite: (patch: Partial<DB['content']['site']> & { categories?: string[] }) => void
  saveSettings: (patch: Partial<DB['settings']>) => void
  extendDeadline: (enrollmentId: string, deadline: string) => Result
  refundOrder: (orderId: string) => Result
  deleteUser: (userId: string) => void
  exportJson: () => string
  importJson: (raw: string) => Result
  resetAll: () => void
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<DB>(() => loadDB())
  const [authOpen, setAuthOpen] = useState(false)
  const [authNext, setAuthNext] = useState('/')
  const ref = useRef(db)
  ref.current = db

  const commit = (recipe: (draft: DB) => void) => {
    const next = clone(ref.current)
    if (!Array.isArray(next.weekComments)) next.weekComments = []
    recipe(next)
    const time = clock(next)
    next.notifications = mergeNotices(next.notifications, expectedNotices(noticeInput(next, time.today, time.minutes)))
    ref.current = next
    localStorage.setItem(KEY, JSON.stringify(next))
    setDb(next)
    return next
  }

  const refresh = () => {
    const time = clock(ref.current)
    const merged = mergeNotices(ref.current.notifications, expectedNotices(noticeInput(ref.current, time.today, time.minutes)))
    if (merged === ref.current.notifications) return
    commit((draft) => {
      draft.notifications = merged
    })
  }

  const pushMembers = () => {
    const current = ref.current
    return api('/api/admin/sync', {
      method: 'POST',
      body: JSON.stringify({
        users: current.users,
        orders: current.orders,
        enrollments: current.enrollments,
      }),
    }).catch(() => {})
  }

  const publishCatalog = () => {
    const current = ref.current
    void api('/api/admin/catalog', {
      method: 'PUT',
      body: JSON.stringify({
        products: current.content.products,
        coupons: current.content.coupons,
        templates: current.content.templates,
        dailyTemplate: current.settings.dailyTemplate,
        remindTemplate: current.settings.remindTemplate,
        doneTemplate: current.settings.doneTemplate,
        buttonLabel: current.settings.buttonLabel,
      }),
    }).catch(() => {})
  }

  const mirror = (enrollmentId: string, body: unknown) => {
    void api(`/api/enrollments/${enrollmentId}`, { method: 'PATCH', body: JSON.stringify(body) }).catch(() => {})
  }

  const pullRemote = async () => {
    let payload: { users: User[]; orders: Order[]; enrollments: Enrollment[] } | null = null
    try {
      payload = await api('/api/admin/snapshot')
    } catch {
      try {
        payload = await api('/api/me')
      } catch {
        return
      }
    }
    if (!payload) return
    const trial = clone(ref.current)
    const before = JSON.stringify([trial.users, trial.orders, trial.enrollments])
    upsertById(trial.users, payload.users, (local, remote) => ({ ...local, ...remote }))
    upsertById(trial.orders, payload.orders, (local, remote) => ({
      ...local,
      ...remote,
      status: local.status === 'refunded' || remote.status === 'refunded' ? 'refunded' as const : remote.status,
    }))
    upsertById(trial.enrollments, payload.enrollments, (local, remote) => ({
      ...local,
      ...remote,
      startDate: local.startDate || remote.startDate,
      notifyTime: local.notifyTime || remote.notifyTime,
      startDeadline: remote.startDeadline > local.startDeadline ? remote.startDeadline : local.startDeadline,
      completed: { ...remote.completed, ...local.completed },
    }))
    if (JSON.stringify([trial.users, trial.orders, trial.enrollments]) === before) return
    commit((draft) => {
      upsertById(draft.users, payload.users, (local, remote) => ({ ...local, ...remote }))
      upsertById(draft.orders, payload.orders, (local, remote) => ({
        ...local,
        ...remote,
        status: local.status === 'refunded' || remote.status === 'refunded' ? 'refunded' as const : remote.status,
      }))
      upsertById(draft.enrollments, payload.enrollments, (local, remote) => ({
        ...local,
        ...remote,
        startDate: local.startDate || remote.startDate,
        notifyTime: local.notifyTime || remote.notifyTime,
        startDeadline: remote.startDeadline > local.startDeadline ? remote.startDeadline : local.startDeadline,
        completed: { ...remote.completed, ...local.completed },
      }))
    })
  }

  useEffect(() => {
    if (!Array.isArray(ref.current.weekComments)) {
      commit((draft) => {
        collectWeekComments(draft)
      })
    }
    refresh()
    void (async () => {
      if (ref.current.adminSession) {
        const result = await loginAdmin(ref.current.settings.adminPassword)
        if (result === 'ok') {
          publishCatalog()
          await pushMembers()
        }
      }
      await pullRemote()
    })()
    const sync = window.setInterval(() => {
      void (async () => {
        if (ref.current.adminSession) await pushMembers()
        await pullRemote()
      })()
    }, 30000)
    const timer = window.setInterval(refresh, 30000)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(sync)
      window.removeEventListener('focus', onFocus)
    }
    // 첫 마운트와 포커스에서만 알림을 맞춥니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const time = clock(db)
  const user = db.users.find((item) => item.id === db.sessionUserId) ?? null

  const value = useMemo<StoreValue>(() => {
    const findUser = (profile: ProfileInput, source: DB) => {
      const phone = normalizePhone(profile.phone)
      return source.users.find((item) => item.kakaoId === profile.kakaoId || (phone && item.phone === phone))
    }

    return {
      db,
      today: time.today,
      user,
      authOpen,
      authNext,
      openAuth: (next = '/') => {
        setAuthNext(next)
        setAuthOpen(true)
      },
      closeAuth: () => setAuthOpen(false),
      loginExisting: (profile) => {
        const found = findUser(profile, ref.current)
        if (!found) return { ok: false, error: '가입 정보가 없어요.' }
        commit((draft) => {
          draft.sessionUserId = found.id
        })
        return { ok: true, userId: found.id }
      },
      signup: (profile, consents) => {
        if (!consents.terms || !consents.privacy) {
          return { ok: false, error: '이용약관과 개인정보 수집에 동의해야 가입할 수 있어요.' }
        }
        const phone = normalizePhone(profile.phone)
        if (!profile.name.trim()) return { ok: false, error: '이름을 입력해 주세요.' }
        if (!phoneOk(phone)) return { ok: false, error: '휴대전화 번호를 확인해 주세요.' }
        if (findUser({ ...profile, phone }, ref.current)) return { ok: false, error: '이미 가입된 번호예요. 로그인해 주세요.' }
        const id = uid('u')
        const nextUser: User = {
          id,
          kakaoId: profile.kakaoId || `sim:${phone}`,
          name: profile.name.trim(),
          phone,
          email: profile.email.trim(),
          createdAt: stampLocal(),
          consents: { ...consents, agreedAt: stampLocal() },
        }
        commit((draft) => {
          draft.users.push(nextUser)
          draft.sessionUserId = id
        })
        return { ok: true, userId: id }
      },
      logout: () => {
        commit((draft) => {
          draft.sessionUserId = null
        })
        void api('/api/session/logout', { method: 'POST', body: '{}' }).catch(() => {})
      },
      enterDemo: () => {
        const existing = ref.current.users.find((item) => item.phone === '01000000000')
        if (existing) {
          commit((draft) => {
            draft.sessionUserId = existing.id
          })
          return
        }
        const today = clock(ref.current).today
        const yesterday = addDays(today, -1)
        const userId = uid('u')
        const orderId = uid('o')
        const enrollmentId = uid('e')
        const purchasedOn = yesterday
        const start = yesterday
        const demoUser: User = {
          id: userId,
          kakaoId: 'sim:01000000000',
          name: '체험 회원',
          phone: '01000000000',
          email: '',
          createdAt: stampLocal(),
          consents: { terms: true, privacy: true, advertising: true, agreedAt: stampLocal() },
        }
        commit((draft) => {
          draft.users.push(demoUser)
          draft.orders.push({
            id: orderId,
            no: `BL-${String(draft.orders.length + 1).padStart(5, '0')}`,
            userId,
            productId: 'p-breath',
            couponCode: '',
            amount: 33000,
            discount: 0,
            status: 'paid',
            method: 'demo',
            purchasedOn,
            createdAt: stampLocal(),
          })
          draft.enrollments.push({
            id: enrollmentId,
            userId,
            productId: 'p-breath',
            orderId,
            purchasedOn,
            startDeadline: defaultDeadline(purchasedOn),
            startDate: start,
            notifyTime: '08:00',
            completed: { 1: yesterday },
            createdAt: `${yesterday}T08:00`,
          })
          draft.submissions.push({
            id: uid('s'),
            userId,
            enrollmentId,
            productId: 'p-breath',
            category: '호흡',
            day: 1,
            note: '넷을 세는 호흡이 가장 편했어요.',
            createdAt: `${yesterday}T08:12`,
          })
          draft.sessionUserId = userId
        })
      },
      quoteCoupon: (productId, code) => {
        const product = ref.current.content.products.find((item) => item.id === productId)
        if (!product) return { ok: false, error: '챌린지를 찾지 못했어요.' }
        const coupon = findCoupon(ref.current.content.coupons, code)
        return evaluateCoupon(coupon, product, clock(ref.current).today)
      },
      purchase: (productId, couponCode, feedback = false) => {
        const current = ref.current
        const session = current.users.find((item) => item.id === current.sessionUserId)
        if (!session) return { ok: false, error: '로그인이 필요해요.' }
        const product = current.content.products.find((item) => item.id === productId)
        if (!product || product.status !== 'published') return { ok: false, error: '지금 판매 중인 챌린지가 아니에요.' }
        const owned = current.enrollments.find((item) => {
          if (item.userId !== session.id || item.productId !== product.id) return false
          const order = current.orders.find((entry) => entry.id === item.orderId)
          if (!order || order.status !== 'paid') return false
          return nextIncompleteDay(enrollmentCompleted(item), product.days.length) != null
        })
        if (owned) return { ok: false, error: '이미 진행 중인 챌린지예요.' }
        let discount = 0
        let amount = product.price
        let applied = ''
        if (couponCode?.trim()) {
          const coupon = findCoupon(current.content.coupons, couponCode)
          const priced = evaluateCoupon(coupon, product, clock(current).today)
          if (!priced.ok) return priced
          discount = priced.discount
          amount = priced.finalPrice
          applied = coupon?.code ?? ''
        }
        if (feedback) amount += feedbackFee
        const enrollmentId = uid('e')
        const today = clock(current).today
        commit((draft) => {
          const coupon = applied ? findCoupon(draft.content.coupons, applied) : undefined
          if (coupon) coupon.usedCount += 1
          const orderId = uid('o')
          draft.orders.push({
            id: orderId,
            no: `BL-${String(draft.orders.length + 1).padStart(5, '0')}`,
            userId: session.id,
            productId: product.id,
            couponCode: applied,
            amount,
            discount,
            status: 'paid',
            method: 'demo',
            feedback: feedback || undefined,
            purchasedOn: today,
            createdAt: stampLocal(),
          })
          draft.enrollments.push({
            id: enrollmentId,
            userId: session.id,
            productId: product.id,
            orderId,
            purchasedOn: today,
            startDeadline: defaultDeadline(today),
            startDate: null,
            notifyTime: '08:00',
            completed: {},
            createdAt: stampLocal(),
          })
        })
        return { ok: true, enrollmentId }
      },
      adoptUser: (user) => {
        commit((draft) => {
          const index = draft.users.findIndex((item) => item.id === user.id || (user.kakaoId && item.kakaoId === user.kakaoId) || item.phone === user.phone)
          if (index >= 0) {
            const previous = draft.users[index].id
            draft.users[index] = { ...draft.users[index], ...user }
            if (previous !== user.id) {
              for (const order of draft.orders) if (order.userId === previous) order.userId = user.id
              for (const enrollment of draft.enrollments) if (enrollment.userId === previous) enrollment.userId = user.id
              for (const submission of draft.submissions) if (submission.userId === previous) submission.userId = user.id
              for (const notice of draft.notifications) if (notice.userId === previous) notice.userId = user.id
              for (const comment of draft.weekComments) if (comment.userId === previous) comment.userId = user.id
            }
          } else draft.users.push(user)
          draft.sessionUserId = user.id
        })
      },
      adoptPurchase: (order, enrollment) => {
        commit((draft) => {
          const existed = draft.orders.some((item) => item.id === order.id)
          if (!existed) {
            draft.orders.push(order)
            const coupon = order.couponCode ? findCoupon(draft.content.coupons, order.couponCode) : undefined
            if (coupon) coupon.usedCount += 1
          } else {
            const index = draft.orders.findIndex((item) => item.id === order.id)
            draft.orders[index] = { ...draft.orders[index], ...order }
          }
          if (!draft.enrollments.some((item) => item.id === enrollment.id)) draft.enrollments.push(enrollment)
        })
      },
      setSchedule: (enrollmentId, startDate, notifyTime) => {
        let error = ''
        commit((draft) => {
          const enrollment = draft.enrollments.find((item) => item.id === enrollmentId)
          const session = draft.users.find((item) => item.id === draft.sessionUserId)
          if (!enrollment || !session || enrollment.userId !== session.id) {
            error = '챌린지를 찾지 못했어요.'
            return
          }
          const today = clock(draft).today
          const map = enrollmentCompleted(enrollment)
          if (!canEditStart(enrollment.startDate, map, today)) {
            error = '시작한 뒤에는 시작일을 바꿀 수 없어요. 알림 시각만 바꿀 수 있어요.'
            return
          }
          const choices = startChoices(enrollment.purchasedOn, enrollment.startDeadline, today)
          if (!choices.includes(startDate)) {
            error = '시작일은 구매일부터 7일 안에서, 오늘 이후로 고를 수 있어요.'
            return
          }
          if (!/^\d{2}:\d{2}$/.test(notifyTime)) {
            error = '알림 시각을 골라 주세요.'
            return
          }
          enrollment.startDate = startDate
          enrollment.notifyTime = notifyTime
        })
        if (!error) mirror(enrollmentId, { startDate, notifyTime })
        return error ? { ok: false, error } : { ok: true }
      },
      setNotifyTime: (enrollmentId, notifyTime) => {
        let error = ''
        commit((draft) => {
          const enrollment = draft.enrollments.find((item) => item.id === enrollmentId)
          const session = draft.users.find((item) => item.id === draft.sessionUserId)
          if (!enrollment || !session || enrollment.userId !== session.id) {
            error = '챌린지를 찾지 못했어요.'
            return
          }
          if (!/^\d{2}:\d{2}$/.test(notifyTime)) {
            error = '알림 시각을 골라 주세요.'
            return
          }
          enrollment.notifyTime = notifyTime
        })
        if (!error) mirror(enrollmentId, { notifyTime })
        return error ? { ok: false, error } : { ok: true }
      },
      completeDay: (enrollmentId, day, note) => {
        let error = ''
        commit((draft) => {
          const enrollment = draft.enrollments.find((item) => item.id === enrollmentId)
          const session = draft.users.find((item) => item.id === draft.sessionUserId)
          const product = draft.content.products.find((item) => item.id === enrollment?.productId)
          const order = draft.orders.find((item) => item.id === enrollment?.orderId)
          if (!enrollment || !session || enrollment.userId !== session.id || !product || !order) {
            error = '진행 정보를 찾지 못했어요.'
            return
          }
          if (order.status !== 'paid') {
            error = '환불된 챌린지예요.'
            return
          }
          const today = clock(draft).today
          const map = enrollmentCompleted(enrollment)
          if (map[day]) return
          const next = nextIncompleteDay(map, product.days.length)
          if (next !== day) {
            error = '아직 열리지 않은 일차예요.'
            return
          }
          const access = dayAccess(
            { startDate: enrollment.startDate, completed: map, duration: product.days.length, today },
            day,
          )
          if (access !== 'ready') {
            error = access === 'waiting' ? '이 일차는 아직 날짜가 아니에요.' : '지금은 진행할 수 없어요.'
            return
          }
          enrollment.completed[String(day)] = today
          const finished = enrollmentCompleted(enrollment)
          draft.submissions.push({
            id: uid('s'),
            userId: session.id,
            enrollmentId: enrollment.id,
            productId: product.id,
            category: product.category,
            day,
            note: note.trim(),
            createdAt: stampLocal(),
          })
          if (day === weekOneEnd(product.days.length) && weekOneDone(finished, product.days.length)) {
            collectWeekComments(draft)
          }
        })
        if (!error) mirror(enrollmentId, { completedDay: day })
        return error ? { ok: false, error } : { ok: true }
      },
      saveWeekComment: (id, comment) => {
        const text = comment.trim()
        if (!text) return { ok: false, error: '댓글을 입력해 주세요.' }
        if (text.length > 500) return { ok: false, error: '댓글은 500자 안으로 적어 주세요.' }
        let error = ''
        commit((draft) => {
          const item = draft.weekComments.find((entry) => entry.id === id)
          const member = draft.users.find((entry) => entry.id === item?.userId)
          const product = draft.content.products.find((entry) => entry.id === item?.productId)
          if (!item || !member) {
            error = '알림을 찾지 못했어요.'
            return
          }
          item.comment = text
          item.commentedAt = stampLocal()
          const noticeId = `week_${item.enrollmentId}`
          const notice = {
            id: noticeId,
            userId: item.userId,
            enrollmentId: item.enrollmentId,
            kind: 'reply' as const,
            day: item.throughDay,
            title: product ? `${product.title} 1주차` : '1주차를 마친 당신에게',
            body: text,
            buttonLabel: '내 챌린지 보기',
            href: '#/me',
            createdAt: stampLocal(),
            read: false,
          }
          const existing = draft.notifications.find((entry) => entry.id === noticeId)
          if (existing) Object.assign(existing, notice)
          else draft.notifications.unshift(notice)
        })
        return error ? { ok: false, error } : { ok: true }
      },
      addLead: (lead) => {
        const phone = normalizePhone(lead.phone)
        if (!lead.name.trim()) return { ok: false, error: '이름을 입력해 주세요.' }
        if (!phoneOk(phone)) return { ok: false, error: '휴대전화 번호를 확인해 주세요.' }
        if (!lead.privacy) return { ok: false, error: '개인정보 수집에 동의해야 신청할 수 있어요.' }
        const duplicated = ref.current.leads.some((item) => item.phone === phone && item.productId === lead.productId)
        if (duplicated) return { ok: false, error: '이미 신청되어 있어요.' }
        commit((draft) => {
          draft.leads.push({
            ...lead,
            name: lead.name.trim(),
            phone,
            email: lead.email.trim(),
            id: uid('l'),
            createdAt: stampLocal(),
          })
        })
        return { ok: true }
      },
      markNoticeRead: (id) => {
        const current = ref.current.notifications.find((item) => item.id === id)
        if (!current || current.read) return
        commit((draft) => {
          const notice = draft.notifications.find((item) => item.id === id)
          if (notice) notice.read = true
        })
      },
      markEnrollmentRead: (enrollmentId) => {
        const today = clock(ref.current).today
        const needs = ref.current.notifications.some(
          (notice) => notice.enrollmentId === enrollmentId && !notice.read && notice.createdAt.startsWith(today),
        )
        if (!needs) return
        commit((draft) => {
          const day = clock(draft).today
          for (const notice of draft.notifications) {
            if (notice.enrollmentId === enrollmentId && notice.createdAt.startsWith(day)) notice.read = true
          }
        })
      },
      adminLogin: () => {
        commit((draft) => {
          draft.adminSession = true
        })
        publishCatalog()
        void pushMembers()
        return { ok: true }
      },
      adminLogout: () => {
        commit((draft) => {
          draft.adminSession = false
        })
        void api('/api/admin/logout', { method: 'POST', body: '{}' }).catch(() => {})
      },
      saveProduct: (product) => {
        if (!product.title.trim() || !product.slug.trim()) return { ok: false, error: '이름과 주소를 입력해 주세요.' }
        if (product.price < 0 || (product.compareAt != null && product.compareAt < 0)) {
          return { ok: false, error: '가격은 0원 이상이어야 해요.' }
        }
        if (product.days.length < 1 || product.days.some((item) => item.movements.length < 1)) {
          return { ok: false, error: '일차마다 동작이 하나 이상 있어야 해요.' }
        }
        const slugTaken = ref.current.content.products.some((item) => item.slug === product.slug && item.id !== product.id)
        if (slugTaken) return { ok: false, error: '같은 주소의 챌린지가 있어요.' }
        commit((draft) => {
          const index = draft.content.products.findIndex((item) => item.id === product.id)
          const next = { ...product, title: product.title.trim(), slug: product.slug.trim(), updatedAt: stampLocal() }
          next.days = next.days.map((item, dayIndex) => ({ ...item, day: dayIndex + 1 }))
          if (!draft.content.categories.includes(next.category) && next.category.trim()) {
            draft.content.categories.push(next.category.trim())
          }
          if (index >= 0) draft.content.products[index] = next
          else draft.content.products.unshift(next)
        })
        publishCatalog()
        return { ok: true }
      },
      deleteProduct: (id) => {
        const used = ref.current.orders.some((item) => item.productId === id && item.status === 'paid')
        if (used) return { ok: false, error: '결제 기록이 있어 삭제 대신 판매 중지를 써 주세요.' }
        commit((draft) => {
          draft.content.products = draft.content.products.filter((item) => item.id !== id)
        })
        publishCatalog()
        return { ok: true }
      },
      saveCoupon: (coupon) => {
        if (!coupon.code.trim()) return { ok: false, error: '쿠폰 코드를 입력해 주세요.' }
        if (coupon.value < 0) return { ok: false, error: '할인 값을 확인해 주세요.' }
        const taken = ref.current.content.coupons.some(
          (item) => item.code.toLowerCase() === coupon.code.trim().toLowerCase() && item.id !== coupon.id,
        )
        if (taken) return { ok: false, error: '같은 코드가 있어요.' }
        commit((draft) => {
          const next = { ...coupon, code: coupon.code.trim() }
          const index = draft.content.coupons.findIndex((item) => item.id === coupon.id)
          if (index >= 0) draft.content.coupons[index] = next
          else draft.content.coupons.unshift(next)
        })
        publishCatalog()
        return { ok: true }
      },
      deleteCoupon: (id) => {
        commit((draft) => {
          draft.content.coupons = draft.content.coupons.filter((item) => item.id !== id)
        })
        publishCatalog()
        return { ok: true }
      },
      saveTemplate: (template) => {
        if (!template.name.trim()) return { ok: false, error: '템플릿 이름을 입력해 주세요.' }
        if (!template.label.trim()) return { ok: false, error: '고객에게 보일 문구를 입력해 주세요.' }
        commit((draft) => {
          const next = { ...template, name: template.name.trim(), label: template.label.trim(), hint: template.hint.trim() }
          const index = draft.content.templates.findIndex((item) => item.id === template.id)
          if (index >= 0) draft.content.templates[index] = next
          else draft.content.templates.push(next)
        })
        publishCatalog()
        return { ok: true }
      },
      deleteTemplate: (id) => {
        const used = ref.current.content.products.some((product) => product.days.some((day) => day.templateId === id))
        if (used) return { ok: false, error: '이 템플릿을 쓰는 일차가 있어요. 먼저 다른 템플릿으로 바꿔 주세요.' }
        if (ref.current.content.templates.length <= 1) return { ok: false, error: '템플릿은 하나 이상 남겨 주세요.' }
        commit((draft) => {
          draft.content.templates = draft.content.templates.filter((item) => item.id !== id)
        })
        publishCatalog()
        return { ok: true }
      },
      saveSite: (patch) => {
        commit((draft) => {
          const { categories, ...site } = patch
          draft.content.site = { ...draft.content.site, ...site }
          if (categories) draft.content.categories = categories.map((item) => item.trim()).filter(Boolean)
        })
        publishCatalog()
      },
      saveSettings: (patch) => {
        commit((draft) => {
          draft.settings = { ...draft.settings, ...patch }
        })
        if ('dailyTemplate' in patch || 'remindTemplate' in patch || 'doneTemplate' in patch || 'buttonLabel' in patch) publishCatalog()
      },
      extendDeadline: (enrollmentId, deadline) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return { ok: false, error: '날짜 형식을 확인해 주세요.' }
        commit((draft) => {
          const enrollment = draft.enrollments.find((item) => item.id === enrollmentId)
          if (enrollment) enrollment.startDeadline = deadline
        })
        mirror(enrollmentId, { startDeadline: deadline })
        return { ok: true }
      },
      refundOrder: (orderId) => {
        commit((draft) => {
          const order = draft.orders.find((item) => item.id === orderId)
          if (order) order.status = 'refunded'
        })
        return { ok: true }
      },
      deleteUser: (userId) => {
        commit((draft) => {
          draft.users = draft.users.filter((item) => item.id !== userId)
          draft.orders = draft.orders.filter((item) => item.userId !== userId)
          draft.enrollments = draft.enrollments.filter((item) => item.userId !== userId)
          draft.submissions = draft.submissions.filter((item) => item.userId !== userId)
          draft.notifications = draft.notifications.filter((item) => item.userId !== userId)
          draft.weekComments = draft.weekComments.filter((item) => item.userId !== userId)
          if (draft.sessionUserId === userId) draft.sessionUserId = null
        })
      },
      exportJson: () => JSON.stringify(ref.current, null, 2),
      importJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as DB
          if (parsed.version !== 1 || !parsed.content?.products || !parsed.settings) {
            return { ok: false, error: '바디문해력 데이터 파일이 아니에요.' }
          }
          const next = hydrateProducts(parsed)
          localStorage.setItem(KEY, JSON.stringify(next))
          ref.current = next
          setDb(next)
          return { ok: true }
        } catch {
          return { ok: false, error: '파일을 읽지 못했어요.' }
        }
      },
      resetAll: () => {
        const fresh = createSeed()
        localStorage.setItem(KEY, JSON.stringify(fresh))
        ref.current = fresh
        setDb(fresh)
      },
    }
    // commit은 ref를 통해 최신 상태를 봅니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user, authOpen, authNext, time.today])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('StoreProvider가 필요해요.')
  return value
}

export function blankProduct(): Product {
  const id = uid('p')
  return {
    id,
    slug: `challenge-${id.slice(-4)}`,
    title: '새 챌린지',
    quote: '',
    subtitle: '',
    description: '',
    category: '호흡',
    emoji: '🌿',
    accent: '#E8F3FF',
    imageUrl: '',
    price: 33000,
    compareAt: null,
    status: 'draft',
    tags: [],
    updatedAt: stampLocal(),
    days: [
      {
        day: 1,
        title: '1일차',
        summary: '',
        templateId: 'tpl-check',
        movements: [
          {
            id: uid('m'),
            name: '오늘의 동작',
            videoUrl: 'https://www.youtube.com/watch?v=tEmt1Znux58',
            description: '동작 설명을 입력하세요.',
            practice: '영상을 본 뒤 혼자 따라 할 내용을 입력하세요.',
          },
        ],
      },
    ],
  }
}

export function blankCoupon(): Coupon {
  return {
    id: uid('c'),
    code: '',
    type: 'amount',
    value: 5000,
    expiresOn: defaultDeadline(todayLocal()),
    maxUses: 0,
    usedCount: 0,
    active: true,
    productIds: [],
  }
}

