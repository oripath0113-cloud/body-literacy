import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createSeed } from './data/seed'
import { expectedNotices, mergeNotices, type NoticeInput } from './lib/notify'
import {
  addDays,
  canEditStart,
  dayAccess,
  defaultDeadline,
  enrollmentCompleted,
  evaluateCoupon,
  findCoupon,
  nextIncompleteDay,
  normalizePhone,
  phoneOk,
  stampLocal,
  startChoices,
  todayLocal,
} from './lib/rules'
import type { Coupon, DB, Lead, Product, ProofTemplate, User } from './types'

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
      tags: product.id === fresh.id && (product.tags.join() === '집중,수험,호흡' || product.tags.join() === '붓기,발목,순환') ? fresh.tags : product.tags,
      days: product.days.map((day, index) => ({
        ...day,
        templateId: known.has(day.templateId) ? day.templateId : fresh.days[index]?.templateId ?? fallback,
      })),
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
  if (db.content.site.heroLead == null || staleHero.includes(db.content.site.heroTitle)) {
    db.content.site = {
      ...seeded.content.site,
      contactEmail: db.content.site.contactEmail,
      kakaoChannel: db.content.site.kakaoChannel,
      faqs: db.content.site.faqs?.length ? db.content.site.faqs : seeded.content.site.faqs,
    }
  }
  return db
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
  purchase: (productId: string, couponCode?: string) => Result<{ enrollmentId: string }>
  quoteCoupon: (productId: string, code: string) => Result<{ discount: number; finalPrice: number }>
  setSchedule: (enrollmentId: string, startDate: string, notifyTime: string) => Result
  setNotifyTime: (enrollmentId: string, notifyTime: string) => Result
  completeDay: (enrollmentId: string, day: number, note: string) => Result
  addLead: (lead: Omit<Lead, 'id' | 'createdAt' | 'phone'> & { phone: string }) => Result
  markNoticeRead: (id: string) => void
  markEnrollmentRead: (enrollmentId: string) => void
  adminLogin: (password: string) => Result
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

  useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, 30000)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(timer)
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
        if (!consents.terms || !consents.privacy || !consents.advertising) {
          return { ok: false, error: '필수 동의에 모두 체크해야 가입할 수 있어요.' }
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
      purchase: (productId, couponCode) => {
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
        })
        return error ? { ok: false, error } : { ok: true }
      },
      addLead: (lead) => {
        const phone = normalizePhone(lead.phone)
        if (!lead.name.trim()) return { ok: false, error: '이름을 입력해 주세요.' }
        if (!phoneOk(phone)) return { ok: false, error: '휴대전화 번호를 확인해 주세요.' }
        if (!lead.privacy || !lead.advertising) return { ok: false, error: '필수 동의에 모두 체크해야 신청할 수 있어요.' }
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
      adminLogin: (password) => {
        if (password !== ref.current.settings.adminPassword) return { ok: false, error: '비밀번호가 맞지 않아요.' }
        commit((draft) => {
          draft.adminSession = true
        })
        return { ok: true }
      },
      adminLogout: () => {
        commit((draft) => {
          draft.adminSession = false
        })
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
        return { ok: true }
      },
      deleteProduct: (id) => {
        const used = ref.current.orders.some((item) => item.productId === id && item.status === 'paid')
        if (used) return { ok: false, error: '결제 기록이 있어 삭제 대신 판매 중지를 써 주세요.' }
        commit((draft) => {
          draft.content.products = draft.content.products.filter((item) => item.id !== id)
        })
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
        return { ok: true }
      },
      deleteCoupon: (id) => {
        commit((draft) => {
          draft.content.coupons = draft.content.coupons.filter((item) => item.id !== id)
        })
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
        return { ok: true }
      },
      deleteTemplate: (id) => {
        const used = ref.current.content.products.some((product) => product.days.some((day) => day.templateId === id))
        if (used) return { ok: false, error: '이 템플릿을 쓰는 일차가 있어요. 먼저 다른 템플릿으로 바꿔 주세요.' }
        if (ref.current.content.templates.length <= 1) return { ok: false, error: '템플릿은 하나 이상 남겨 주세요.' }
        commit((draft) => {
          draft.content.templates = draft.content.templates.filter((item) => item.id !== id)
        })
        return { ok: true }
      },
      saveSite: (patch) => {
        commit((draft) => {
          const { categories, ...site } = patch
          draft.content.site = { ...draft.content.site, ...site }
          if (categories) draft.content.categories = categories.map((item) => item.trim()).filter(Boolean)
        })
      },
      saveSettings: (patch) => {
        commit((draft) => {
          draft.settings = { ...draft.settings, ...patch }
        })
      },
      extendDeadline: (enrollmentId, deadline) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return { ok: false, error: '날짜 형식을 확인해 주세요.' }
        commit((draft) => {
          const enrollment = draft.enrollments.find((item) => item.id === enrollmentId)
          if (enrollment) enrollment.startDeadline = deadline
        })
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

