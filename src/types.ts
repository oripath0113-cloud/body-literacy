export type ProductStatus = 'draft' | 'published' | 'coming_soon'
export type CouponType = 'percent' | 'amount'
export type OrderStatus = 'paid' | 'refunded'
export type NoticeKind = 'daily' | 'remind-start' | 'done' | 'reply'

export type ProofKind = 'check' | 'note' | 'count' | 'photo'

export type BreathKind = 'in' | 'hold' | 'out'

export interface BreathPhase {
  kind: BreathKind
  seconds: number
  /** 들숨·날숨을 몇 번 끊어서 쉴지. 1이면 한 번에, 2 이상이면 그 횟수만큼 나뉜다. */
  beats?: number
}

export interface Movement {
  id: string
  name: string
  videoUrl: string
  description: string
  practice: string
  breath?: BreathPhase[]
  breathSets?: number
}

export interface ProofTemplate {
  id: string
  name: string
  proof: ProofKind
  label: string
  hint: string
}

export interface ChallengeDay {
  day: number
  title: string
  summary: string
  keyword?: string
  detail?: string
  section?: string
  templateId: string
  movements: Movement[]
}

export interface Product {
  id: string
  slug: string
  title: string
  headline?: string
  quote: string
  subtitle: string
  description: string
  category: string
  emoji: string
  accent: string
  imageUrl: string
  price: number
  compareAt: number | null
  status: ProductStatus
  tags: string[]
  days: ChallengeDay[]
  updatedAt: string
}

export interface Coupon {
  id: string
  code: string
  type: CouponType
  value: number
  expiresOn: string
  maxUses: number
  usedCount: number
  active: boolean
  productIds: string[]
}

export interface Faq {
  q: string
  a: string
}

export interface BusinessProfile {
  name: string
  representative: string
  registrationNo: string
  mailOrderNo: string
  address: string
  phone: string
  privacyOfficer: string
}

export interface SiteContent {
  banner: string
  heroEyebrow: string
  heroTitle: string
  heroLead: string
  heroSubtitle: string
  contactEmail: string
  kakaoChannel: string
  business: BusinessProfile
  faqs: Faq[]
}

export interface Content {
  categories: string[]
  products: Product[]
  coupons: Coupon[]
  templates: ProofTemplate[]
  site: SiteContent
}

export interface Consents {
  terms: boolean
  privacy: boolean
  advertising: boolean
  agreedAt: string
}

export interface User {
  id: string
  kakaoId: string
  name: string
  phone: string
  email: string
  createdAt: string
  consents: Consents
}

export interface Order {
  id: string
  no: string
  userId: string
  productId: string
  couponCode: string
  amount: number
  discount: number
  status: OrderStatus
  method: string
  feedback?: boolean
  purchasedOn: string
  createdAt: string
  paymentKey?: string
}

export interface Enrollment {
  id: string
  userId: string
  productId: string
  orderId: string
  purchasedOn: string
  startDeadline: string
  startDate: string | null
  notifyTime: string
  completed: Record<string, string>
  createdAt: string
}

export interface Submission {
  id: string
  userId: string
  enrollmentId: string
  productId: string
  category: string
  day: number
  note: string
  createdAt: string
}

export interface Lead {
  id: string
  name: string
  phone: string
  email: string
  productId: string | null
  category: string
  privacy: boolean
  advertising: boolean
  createdAt: string
}

export interface Notice {
  id: string
  userId: string
  enrollmentId: string
  kind: NoticeKind
  day: number | null
  title: string
  body: string
  buttonLabel: string
  href: string
  createdAt: string
  read: boolean
}

export interface WeekComment {
  id: string
  enrollmentId: string
  userId: string
  productId: string
  week: 1
  throughDay: number
  completedOn: string
  comment: string
  commentedAt: string | null
  createdAt: string
}

export interface Settings {
  adminPassword: string
  kakaoJsKey: string
  simulatedToday: string | null
  dailyTemplate: string
  remindTemplate: string
  doneTemplate: string
  buttonLabel: string
}

export interface DB {
  version: number
  users: User[]
  orders: Order[]
  enrollments: Enrollment[]
  submissions: Submission[]
  leads: Lead[]
  notifications: Notice[]
  weekComments: WeekComment[]
  sessionUserId: string | null
  adminSession: boolean
  settings: Settings
  content: Content
}
