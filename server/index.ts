import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { consentedIds } from '../src/lib/delivery.ts'
import { expectedNotices } from '../src/lib/notify.ts'
import {
  canEditStart,
  dayAccess,
  defaultDeadline,
  enrollmentCompleted,
  evaluateCoupon,
  feedbackFee,
  findCoupon,
  nextIncompleteDay,
  phoneOk,
  stampLocal,
  startChoices,
  todayLocal,
} from '../src/lib/rules.ts'
import type { Enrollment, Order, User } from '../src/types.ts'
import {
  deletePending,
  deleteSession,
  findUser,
  getDelivery,
  getOrder,
  getPending,
  getSession,
  getUser,
  listDeliveries,
  listEnrollments,
  listOrders,
  listUsers,
  readCatalog,
  readPasswordHash,
  saveDelivery,
  saveEnrollment,
  saveOrder,
  savePending,
  saveSession,
  saveUser,
  writeCatalog,
  writePasswordHash,
  type Catalog,
  type DeliveryRow,
  type PendingPayment,
  type SessionRow,
} from './db.ts'
import {
  advertisement,
  alimtalkVariables,
  cancelPayapp,
  displayPhone,
  env,
  kakaoProfile,
  messagesReady,
  payappReady,
  requestPayapp,
  sendSolapi,
} from './providers.ts'

function loadEnv() {
  const file = path.join(process.cwd(), '.env')
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] == null) process.env[key] = value
  }
}

loadEnv()

function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 32).toString('hex')
  return `${salt}:${hash}`
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function writeSharedPassword(password: string) {
  const hash = createHash('sha256').update(password).digest('hex')
  const file = path.resolve(repoRoot, 'public/admin-gate.json')
  writeFileSync(file, `${JSON.stringify({ hash }, null, 2)}\n`)
}

function checkPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const next = scryptSync(password, salt, 32)
  const prev = Buffer.from(hash, 'hex')
  if (next.length !== prev.length) return false
  return timingSafeEqual(next, prev)
}

if (!readPasswordHash()) writePasswordHash(hashPassword(env('ADMIN_PASSWORD') || 'bodyliteracy'))

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const hits = new Map<string, { n: number; at: number }>()

function limited(key: string, max: number, windowMs: number) {
  const now = Date.now()
  const row = hits.get(key)
  if (!row || now - row.at > windowMs) {
    hits.set(key, { n: 1, at: now })
    return false
  }
  row.n += 1
  return row.n > max
}

function clientIp(req: IncomingMessage) {
  return req.socket.remoteAddress || 'local'
}

function cookies(header: string | undefined) {
  const out: Record<string, string> = {}
  for (const part of (header || '').split(';')) {
    const eq = part.indexOf('=')
    if (eq < 1) continue
    out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim())
  }
  return out
}

function allowedOrigin(origin: string) {
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return true
  return Boolean(env('ALLOWED_ORIGIN') && origin === env('ALLOWED_ORIGIN'))
}

function applyCors(req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin
  if (typeof origin === 'string' && allowedOrigin(origin)) {
    res.setHeader('access-control-allow-origin', origin)
    res.setHeader('access-control-allow-credentials', 'true')
    res.setHeader('access-control-allow-headers', 'content-type, x-body-literacy, x-dispatch-secret')
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, OPTIONS')
    res.setHeader('access-control-allow-private-network', 'true')
    res.setHeader('vary', 'Origin')
  }
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('x-frame-options', 'DENY')
  res.setHeader('referrer-policy', 'no-referrer')
  res.setHeader('cache-control', 'no-store')
}

function send(res: ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.end(payload)
}

function sessionCookie(id: string, origin: string, clear = false) {
  const local = !origin || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
  const parts = [
    `bl_session=${clear ? '' : id}`,
    'HttpOnly',
    'Path=/',
    clear ? 'Max-Age=0' : 'Max-Age=1209600',
    `SameSite=${local ? 'Lax' : 'None'}`,
  ]
  if (!local) parts.push('Secure')
  return parts.join('; ')
}

function currentSession(req: IncomingMessage) {
  const id = cookies(req.headers.cookie).bl_session
  if (!id) return undefined
  return getSession(id)
}

function openSession(res: ServerResponse, origin: string, patch: { userId?: string | null; admin?: boolean }) {
  const session: SessionRow = {
    id: randomBytes(32).toString('hex'),
    userId: patch.userId ?? null,
    admin: Boolean(patch.admin),
    expires: Date.now() + 14 * 24 * 60 * 60 * 1000,
  }
  saveSession(session)
  res.setHeader('set-cookie', sessionCookie(session.id, origin))
  return session
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 1_000_000) {
        reject(new HttpError(413, '요청이 너무 커요.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) return resolve({})
      try {
        const parsed = JSON.parse(raw) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, '요청 형식을 확인해 주세요.'))
          return
        }
        resolve(parsed as Record<string, unknown>)
      } catch {
        reject(new HttpError(400, '요청 형식을 확인해 주세요.'))
      }
    })
    req.on('error', () => reject(new HttpError(400, '요청을 읽지 못했어요.')))
  })
}

function asText(value: unknown, max = 4000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function ownsOpenChallenge(userId: string, productId: string, days: number) {
  return listEnrollments().some((enrollment) => {
    if (enrollment.userId !== userId || enrollment.productId !== productId) return false
    const order = getOrder(enrollment.orderId)
    if (!order || order.status !== 'paid') return false
    return nextIncompleteDay(enrollmentCompleted(enrollment), days) != null
  })
}

function priceFor(userId: string, productId: string, couponCode: string) {
  const catalog = readCatalog()
  const product = catalog.products.find((item) => item.id === productId)
  if (!product || product.status !== 'published') throw new HttpError(400, '지금 판매 중인 챌린지가 아니에요.')
  if (ownsOpenChallenge(userId, product.id, product.days.length)) throw new HttpError(400, '이미 진행 중인 챌린지예요.')
  let discount = 0
  let amount = product.price
  let applied = ''
  if (couponCode.trim()) {
    const coupon = findCoupon(catalog.coupons, couponCode)
    const priced = evaluateCoupon(coupon, product, todayLocal())
    if (!priced.ok) throw new HttpError(400, priced.error)
    discount = priced.discount
    amount = priced.finalPrice
    applied = coupon?.code ?? ''
  }
  if (!Number.isInteger(amount) || amount < 0) throw new HttpError(400, '결제 금액을 확인해 주세요.')
  return { product, discount, amount, applied }
}

function fulfill(pending: PendingPayment, method: string, paymentKey = '') {
  const existing = getOrder(pending.orderId)
  if (existing) {
    const enrollment = listEnrollments().find((item) => item.orderId === existing.id)
    if (!enrollment) throw new HttpError(500, '주문은 있는데 진행 정보가 없어요.')
    return { order: existing, enrollment }
  }
  const today = todayLocal()
  const order: Order = {
    id: pending.orderId,
    no: `BL-${String(listOrders().length + 1).padStart(5, '0')}`,
    userId: pending.userId,
    productId: pending.productId,
    couponCode: pending.couponCode,
    amount: pending.amount,
    discount: pending.discount,
    status: 'paid',
    method,
    purchasedOn: today,
    createdAt: stampLocal(),
    ...(paymentKey ? { paymentKey } : {}),
    ...(pending.feedback ? { feedback: true } : {}),
  }
  const enrollment: Enrollment = {
    id: `e_${randomBytes(6).toString('hex')}`,
    userId: pending.userId,
    productId: pending.productId,
    orderId: order.id,
    purchasedOn: today,
    startDeadline: defaultDeadline(today),
    startDate: null,
    notifyTime: '08:00',
    completed: {},
    createdAt: stampLocal(),
  }
  saveOrder(order)
  saveEnrollment(enrollment)
  if (pending.couponCode) {
    const catalog = readCatalog()
    const coupon = findCoupon(catalog.coupons, pending.couponCode)
    if (coupon) {
      coupon.usedCount += 1
      writeCatalog(catalog)
    }
  }
  deletePending(pending.orderId)
  return { order, enrollment }
}

function requireUser(session: SessionRow | undefined) {
  if (!session?.userId) throw new HttpError(401, '로그인이 필요해요.')
  const user = getUser(session.userId)
  if (!user) throw new HttpError(401, '로그인이 필요해요.')
  return user
}

function requireAdmin(session: SessionRow | undefined) {
  if (!session?.admin) throw new HttpError(401, '관리자 로그인이 필요해요.')
}

function noticeVars(notice: { userId: string; enrollmentId: string; day: number | null; kind: string }) {
  const enrollment = listEnrollments().find((item) => item.id === notice.enrollmentId)
  const user = getUser(notice.userId)
  const product = readCatalog().products.find((item) => item.id === enrollment?.productId)
  const day = notice.day ? product?.days[notice.day - 1] : undefined
  const base = (env('PUBLIC_SITE_URL') || 'https://oripath0113-cloud.github.io/body-literacy').replace(/\/$/, '')
  const path = notice.kind === 'remind-start'
    ? `/start/${enrollment?.id ?? ''}`
    : notice.kind === 'done'
      ? `/basket/${enrollment?.id ?? ''}`
      : `/go/${enrollment?.id ?? ''}`
  return {
    name: user?.name ?? '',
    product: product?.title ?? '',
    day: notice.day ? String(notice.day) : '',
    title: day?.title ?? '',
    time: enrollment?.notifyTime ?? '',
    deadline: enrollment?.startDeadline ?? '',
    link: `${base}/#${path}`,
  }
}

function templateId(kind: string) {
  if (kind === 'daily') return env('ALIMTALK_TEMPLATE_DAILY')
  if (kind === 'remind-start') return env('ALIMTALK_TEMPLATE_REMIND')
  if (kind === 'done') return env('ALIMTALK_TEMPLATE_DONE')
  return ''
}

let dispatching = false

async function dispatchNotices() {
  if (dispatching) return { sent: 0 }
  dispatching = true
  let sent = 0
  try {
    const catalog = readCatalog()
    const now = new Date()
    const notices = expectedNotices({
      today: todayLocal(now),
      minutes: now.getHours() * 60 + now.getMinutes(),
      users: listUsers(),
      products: catalog.products,
      orders: listOrders(),
      enrollments: listEnrollments(),
      dailyTemplate: catalog.dailyTemplate,
      remindTemplate: catalog.remindTemplate,
      doneTemplate: catalog.doneTemplate,
      buttonLabel: catalog.buttonLabel,
    })
    for (const notice of notices) {
      if (notice.kind === 'reply') continue
      const previous = getDelivery(notice.id)
      const ready = messagesReady() && Boolean(templateId(notice.kind))
      if (previous && (previous.status !== 'skipped' || !ready)) continue
      const user = getUser(notice.userId)
      const row: DeliveryRow = {
        id: notice.id,
        userId: notice.userId,
        name: user?.name ?? '',
        phone: user ? displayPhone(user.phone) : '',
        channel: 'alimtalk',
        title: notice.title,
        body: notice.body,
        status: 'skipped',
        detail: '발송 키가 없어요.',
        at: stampLocal(),
      }
      if (!user || !phoneOk(user.phone)) {
        row.status = 'failed'
        row.detail = '받을 휴대전화 번호가 없어요.'
        saveDelivery(row)
        continue
      }
      if (!messagesReady()) {
        saveDelivery(row)
        continue
      }
      const template = templateId(notice.kind)
      if (!template) {
        row.detail = '알림톡 템플릿 아이디가 없어요.'
        saveDelivery(row)
        continue
      }
      try {
        await sendSolapi({
          to: user.phone,
          from: env('SOLAPI_SENDER'),
          kakaoOptions: {
            pfId: env('KAKAO_PF_ID'),
            templateId: template,
            variables: alimtalkVariables(noticeVars(notice)),
          },
        })
        row.status = 'sent'
        row.detail = '알림톡을 보냈어요.'
        sent += 1
      } catch (error) {
        row.status = 'failed'
        row.detail = error instanceof Error ? error.message : '발송에 실패했어요.'
      }
      saveDelivery(row)
    }
  } finally {
    dispatching = false
  }
  return { sent }
}

function sameSecret(given: string, expected: string) {
  const left = Buffer.from(given)
  const right = Buffer.from(expected)
  if (!expected || left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

function paidView(orderId: string) {
  const order = getOrder(orderId)
  const enrollment = listEnrollments().find((item) => item.orderId === order?.id)
  return order && enrollment ? { order, enrollment } : undefined
}

async function receivePayapp(req: IncomingMessage, res: ServerResponse) {
  const raw = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > 100_000) {
        reject(new HttpError(413, '요청이 너무 커요.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', () => reject(new HttpError(400, '결제 통보를 읽지 못했어요.')))
  })
  const form = Object.fromEntries(new URLSearchParams(raw))
  const trusted = sameSecret(form.userid || '', env('PAYAPP_USERID'))
    && sameSecret(form.linkkey || '', env('PAYAPP_LINKKEY'))
    && sameSecret(form.linkval || '', env('PAYAPP_LINKVAL'))
  if (!trusted) throw new HttpError(403, '페이앱 확인값이 달라요.')
  const orderId = (form.var1 || '').slice(0, 80)
  const price = Number(form.price)
  const state = form.pay_state || ''
  if (state === '4') {
    const existing = paidView(orderId)
    if (existing) {
      res.statusCode = 200
      res.end('SUCCESS')
      return
    }
    const pending = getPending(orderId)
    if (!pending || !Number.isInteger(price) || price !== pending.amount || !form.mul_no) {
      throw new HttpError(400, '결제 금액이 주문과 달라요.')
    }
    fulfill(pending, 'card', form.mul_no)
  } else if (state === '9' || state === '64') {
    const order = getOrder(orderId)
    if (order && order.status === 'paid' && order.amount === price) saveOrder({ ...order, status: 'refunded' })
  }
  res.statusCode = 200
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.end('SUCCESS')
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  applyCors(req, res)
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
  if (origin && !allowedOrigin(origin)) throw new HttpError(403, '이 주소에서의 요청은 거절돼요.')
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  if (url.pathname === '/api/pay/payapp' && req.method === 'POST') {
    await receivePayapp(req, res)
    return
  }
  if (url.pathname === '/api/pay/return' && (req.method === 'GET' || req.method === 'POST')) {
    const site = (env('PUBLIC_SITE_URL') || 'https://oripath0113-cloud.github.io/body-literacy').replace(/\/$/, '')
    const orderId = url.searchParams.get('orderId') || ''
    res.statusCode = 303
    res.setHeader('location', `${site}/#/pay/success?orderId=${encodeURIComponent(orderId)}`)
    res.end()
    return
  }
  const mutation = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH'
  if (mutation && req.headers['x-body-literacy'] !== '1') throw new HttpError(403, '요청 출처를 확인하지 못했어요.')
  const session = currentSession(req)
  const body = mutation ? await readBody(req) : {}

  if (req.method === 'GET' && url.pathname === '/api/health') {
    send(res, 200, { ok: true, payapp: payappReady(), kakao: true, messages: messagesReady() })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/session/kakao') {
    if (limited(`kakao:${clientIp(req)}`, 20, 10 * 60 * 1000)) throw new HttpError(429, '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.')
    const accessToken = asText(body.accessToken, 2000)
    if (!accessToken) throw new HttpError(400, '카카오 로그인을 다시 시도해 주세요.')
    const profile = await kakaoProfile(accessToken).catch((error: unknown) => {
      throw new HttpError(400, error instanceof Error ? error.message : '카카오 계정을 확인하지 못했어요.')
    })
    const typedName = asText(body.name, 40)
    const name = profile.name || typedName
    if (!name) throw new HttpError(400, '카카오 이름 또는 가입 이름을 확인해 주세요.')
    const existing = findUser(profile.kakaoId, profile.phone)
    if (!existing) {
      const consents = body.consents as { terms?: boolean; privacy?: boolean; advertising?: boolean } | undefined
      if (!consents?.terms || !consents.privacy) {
        send(res, 200, { needsConsent: true, profile: { ...profile, name } })
        return
      }
      const user: User = {
        id: `u_${randomBytes(6).toString('hex')}`,
        kakaoId: profile.kakaoId,
        name,
        phone: profile.phone,
        email: profile.email,
        createdAt: stampLocal(),
        consents: {
          terms: true,
          privacy: true,
          advertising: Boolean(consents.advertising),
          agreedAt: stampLocal(),
        },
      }
      saveUser(user)
      openSession(res, origin, { userId: user.id })
      send(res, 200, { user })
      return
    }
    openSession(res, origin, { userId: existing.id })
    send(res, 200, { user: existing })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/session/logout') {
    if (session) deleteSession(session.id)
    res.setHeader('set-cookie', sessionCookie('', origin, true))
    send(res, 200, { ok: true })
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/me') {
    const user = requireUser(session)
    send(res, 200, {
      users: [user],
      orders: listOrders().filter((order) => order.userId === user.id),
      enrollments: listEnrollments().filter((enrollment) => enrollment.userId === user.id),
    })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/login') {
    if (limited(`admin:${clientIp(req)}`, 8, 10 * 60 * 1000)) throw new HttpError(429, '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.')
    const password = asText(body.password, 100)
    const stored = readPasswordHash()
    if (!stored || !checkPassword(password, stored)) throw new HttpError(401, '비밀번호가 맞지 않아요.')
    openSession(res, origin, { admin: true, userId: session?.userId ?? null })
    send(res, 200, { ok: true })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/logout') {
    if (session) deleteSession(session.id)
    res.setHeader('set-cookie', sessionCookie('', origin, true))
    send(res, 200, { ok: true })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/password') {
    const password = asText(body.password, 100)
    const current = asText(body.current, 100)
    if (password.length < 8) throw new HttpError(400, '비밀번호는 8자 이상으로 해 주세요.')
    const stored = readPasswordHash()
    const knowsCurrent = Boolean(current && stored && checkPassword(current, stored))
    const stillSharedDefault = Boolean(stored && checkPassword('bodyliteracy', stored))
    if (!session?.admin && !knowsCurrent && !stillSharedDefault) throw new HttpError(401, '지금 비밀번호가 맞지 않아요.')
    writePasswordHash(hashPassword(password))
    writeSharedPassword(password)
    send(res, 200, { ok: true })
    return
  }

  if (req.method === 'PUT' && url.pathname === '/api/admin/catalog') {
    requireAdmin(session)
    const current = readCatalog()
    const products = Array.isArray(body.products) ? body.products as Catalog['products'] : current.products
    const incoming = Array.isArray(body.coupons) ? body.coupons as Catalog['coupons'] : current.coupons
    const coupons = incoming.map((coupon) => {
      const previous = current.coupons.find((item) => item.id === coupon.id)
      return { ...coupon, usedCount: Math.max(coupon.usedCount || 0, previous?.usedCount || 0) }
    })
    writeCatalog({
      products,
      coupons,
      templates: Array.isArray(body.templates) ? body.templates as Catalog['templates'] : current.templates,
      dailyTemplate: asText(body.dailyTemplate, 2000) || current.dailyTemplate,
      remindTemplate: asText(body.remindTemplate, 2000) || current.remindTemplate,
      doneTemplate: asText(body.doneTemplate, 2000) || current.doneTemplate,
      buttonLabel: asText(body.buttonLabel, 40) || current.buttonLabel,
    })
    send(res, 200, { ok: true })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/sync') {
    requireAdmin(session)
    const users = Array.isArray(body.users) ? body.users : []
    const orders = Array.isArray(body.orders) ? body.orders : []
    const enrollments = Array.isArray(body.enrollments) ? body.enrollments : []
    for (const item of users) {
      if (!item || typeof item !== 'object') continue
      const user = item as User
      if (!user.id || !user.name || !phoneOk(user.phone) || !user.consents) continue
      const existing = getUser(user.id)
      saveUser(existing ? { ...existing, ...user, id: existing.id } : user)
    }
    for (const item of orders) {
      if (!item || typeof item !== 'object') continue
      const order = item as Order
      if (!order.id || !order.userId || !order.productId) continue
      if (order.status !== 'paid' && order.status !== 'refunded') continue
      const existing = getOrder(order.id)
      if (!existing) {
        if (order.method === 'card') continue
        saveOrder(order)
        continue
      }
      if (existing.status === 'paid' && order.status === 'refunded' && existing.method !== 'card') {
        saveOrder({ ...existing, status: 'refunded' })
      }
    }
    for (const item of enrollments) {
      if (!item || typeof item !== 'object') continue
      const enrollment = item as Enrollment
      if (!enrollment.id || !enrollment.userId || !enrollment.orderId || !getOrder(enrollment.orderId)) continue
      const existing = listEnrollments().find((entry) => entry.id === enrollment.id)
      if (!existing) {
        saveEnrollment(enrollment)
        continue
      }
      const deadline = enrollment.startDeadline > existing.startDeadline ? enrollment.startDeadline : existing.startDeadline
      saveEnrollment({
        ...existing,
        ...enrollment,
        startDate: enrollment.startDate || existing.startDate,
        notifyTime: enrollment.notifyTime || existing.notifyTime,
        startDeadline: deadline,
        completed: { ...existing.completed, ...enrollment.completed },
      })
    }
    send(res, 200, { ok: true })
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/snapshot') {
    requireAdmin(session)
    send(res, 200, { users: listUsers(), orders: listOrders(), enrollments: listEnrollments() })
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/admin/messages') {
    requireAdmin(session)
    send(res, 200, { messages: listDeliveries() })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/pay/quote' || req.method === 'POST' && url.pathname === '/api/pay/prepare') {
    const user = requireUser(session)
    const feedback = body.feedback === true
    const priced = priceFor(user.id, asText(body.productId, 80), asText(body.couponCode, 40))
    const amount = priced.amount + (feedback ? feedbackFee : 0)
    if (url.pathname === '/api/pay/quote') {
      send(res, 200, { amount: priced.amount, discount: priced.discount, orderName: priced.product.title })
      return
    }
    if (!payappReady()) {
      send(res, 200, { demo: true })
      return
    }
    if (!phoneOk(user.phone)) throw new HttpError(400, '결제 안내를 받을 휴대전화 번호가 없어요.')
    if (amount === 0) {
      const pending: PendingPayment = {
        orderId: `bl${randomBytes(12).toString('hex')}`,
        userId: user.id,
        productId: priced.product.id,
        couponCode: priced.applied,
        amount: 0,
        discount: priced.discount,
        orderName: priced.product.title,
        createdAt: Date.now(),
      }
      send(res, 200, { free: true, ...fulfill(pending, 'free') })
      return
    }
    const pending: PendingPayment = {
      orderId: `bl${randomBytes(12).toString('hex')}`,
      userId: user.id,
      productId: priced.product.id,
      couponCode: priced.applied,
      amount,
      discount: priced.discount,
      orderName: priced.product.title,
      ...(feedback ? { feedback: true } : {}),
      createdAt: Date.now(),
    }
    const requested = await requestPayapp({
      orderId: pending.orderId,
      productId: pending.productId,
      userId: user.id,
      orderName: pending.orderName,
      amount: pending.amount,
      phone: user.phone,
      email: user.email,
    }).catch((error: unknown) => {
      throw new HttpError(400, error instanceof Error ? error.message : '페이앱 결제 창을 열지 못했어요.')
    })
    savePending(pending)
    send(res, 200, { orderId: pending.orderId, amount: pending.amount, payurl: requested.payurl })
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/pay/status') {
    const user = requireUser(session)
    const orderId = (url.searchParams.get('orderId') || '').slice(0, 80)
    const existing = paidView(orderId)
    if (existing && existing.order.userId === user.id) {
      send(res, 200, { status: 'paid', ...existing })
      return
    }
    const pending = getPending(orderId)
    if (pending && pending.userId === user.id) {
      send(res, 200, { status: 'pending' })
      return
    }
    throw new HttpError(404, '확인할 주문이 없어요.')
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/refund') {
    requireAdmin(session)
    const order = getOrder(asText(body.orderId, 80))
    if (!order) throw new HttpError(404, '주문을 찾지 못했어요.')
    if (order.status === 'refunded') {
      send(res, 200, { order })
      return
    }
    const paymentKey = 'paymentKey' in order && typeof order.paymentKey === 'string' ? order.paymentKey : ''
    if (paymentKey) {
      await cancelPayapp(paymentKey).catch((error: unknown) => {
        throw new HttpError(400, error instanceof Error ? error.message : '카드 취소에 실패했어요.')
      })
    }
    const next = { ...order, status: 'refunded' as const }
    saveOrder(next)
    send(res, 200, { order: next })
    return
  }

  const enrollmentMatch = url.pathname.match(/^\/api\/enrollments\/([\w-]+)$/)
  if (req.method === 'PATCH' && enrollmentMatch) {
    const enrollment = listEnrollments().find((item) => item.id === enrollmentMatch[1])
    if (!enrollment) throw new HttpError(404, '챌린지를 찾지 못했어요.')
    if ('startDeadline' in body) {
      requireAdmin(session)
      const deadline = asText(body.startDeadline, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) throw new HttpError(400, '날짜 형식을 확인해 주세요.')
      enrollment.startDeadline = deadline
    } else {
      const user = requireUser(session)
      if (enrollment.userId !== user.id) throw new HttpError(403, '이 챌린지를 바꿀 수 없어요.')
      const today = todayLocal()
      if (typeof body.startDate === 'string') {
        const map = enrollmentCompleted(enrollment)
        if (!canEditStart(enrollment.startDate, map, today)) throw new HttpError(400, '시작한 뒤에는 시작일을 바꿀 수 없어요.')
        const startDate = asText(body.startDate, 10)
        if (!startChoices(enrollment.purchasedOn, enrollment.startDeadline, today).includes(startDate)) {
          throw new HttpError(400, '고를 수 없는 시작일이에요.')
        }
        enrollment.startDate = startDate
      }
      if (typeof body.notifyTime === 'string' && /^\d{2}:\d{2}$/.test(body.notifyTime)) enrollment.notifyTime = body.notifyTime
      if (typeof body.completedDay === 'number' && Number.isInteger(body.completedDay)) {
        const product = readCatalog().products.find((item) => item.id === enrollment.productId)
        const order = getOrder(enrollment.orderId)
        if (!product || !order || order.status !== 'paid') throw new HttpError(400, '진행할 수 없는 챌린지예요.')
        const map = enrollmentCompleted(enrollment)
        const day = body.completedDay
        if (!map[day]) {
          const next = nextIncompleteDay(map, product.days.length)
          const access = dayAccess(
            { startDate: enrollment.startDate, completed: map, duration: product.days.length, today },
            day,
          )
          if (next !== day || access !== 'ready') throw new HttpError(409, '아직 열리지 않은 일차예요.')
          enrollment.completed[String(day)] = today
        }
      }
    }
    saveEnrollment(enrollment)
    send(res, 200, { enrollment })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/admin/ads') {
    requireAdmin(session)
    const ids = Array.isArray(body.userIds) ? body.userIds.filter((id): id is string => typeof id === 'string') : []
    const channel = body.channel === 'friend' ? 'friend' : body.channel === 'sms' ? 'sms' : ''
    if (!channel) throw new HttpError(400, '문자 또는 친구톡을 골라 주세요.')
    if (ids.length === 0) throw new HttpError(400, '보낼 회원을 골라 주세요.')
    const users = listUsers().map((user) => ({ ...user, advertising: user.consents.advertising }))
    const picked = consentedIds(users, ids)
    if (picked.allowed.length === 0) throw new HttpError(400, '고른 회원 중 광고 수신에 동의한 사람이 없어요.')
    let text = ''
    try {
      text = advertisement(asText(body.body, 1000))
    } catch (error) {
      throw new HttpError(400, error instanceof Error ? error.message : '광고를 보내지 못했어요.')
    }
    const results: DeliveryRow[] = []
    for (const id of picked.blocked) {
      const user = getUser(id)
      const row: DeliveryRow = {
        id: `ad_${randomBytes(6).toString('hex')}`,
        userId: id,
        name: user?.name ?? '',
        phone: user ? displayPhone(user.phone) : '',
        channel,
        title: '광고',
        body: text,
        status: 'skipped',
        detail: '광고 수신 동의가 없어요.',
        at: stampLocal(),
      }
      saveDelivery(row)
      results.push(row)
    }
    for (const id of picked.allowed) {
      const user = getUser(id)
      const row: DeliveryRow = {
        id: `ad_${randomBytes(6).toString('hex')}`,
        userId: id,
        name: user?.name ?? '',
        phone: user ? displayPhone(user.phone) : '',
        channel,
        title: '광고',
        body: text,
        status: 'skipped',
        detail: '발송 키가 없어요.',
        at: stampLocal(),
      }
      if (!user || !phoneOk(user.phone)) {
        row.status = 'failed'
        row.detail = '받을 휴대전화 번호가 없어요.'
      } else if (!messagesReady()) {
        row.detail = '발송 키가 없어요.'
      } else if (channel === 'friend' && !env('KAKAO_PF_ID')) {
        row.detail = '카카오 채널 아이디가 없어요.'
      } else {
        try {
          const message = channel === 'sms'
            ? { to: user.phone, from: env('SOLAPI_SENDER'), text }
            : { to: user.phone, from: env('SOLAPI_SENDER'), text, kakaoOptions: { pfId: env('KAKAO_PF_ID') } }
          await sendSolapi(message)
          row.status = 'sent'
          row.detail = channel === 'sms' ? '문자를 보냈어요.' : '친구톡을 보냈어요.'
        } catch (error) {
          row.status = 'failed'
          row.detail = error instanceof Error ? error.message : '발송에 실패했어요.'
        }
      }
      saveDelivery(row)
      results.push(row)
    }
    send(res, 200, { results })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/jobs/dispatch') {
    const secret = env('DISPATCH_SECRET')
    const given = req.headers['x-dispatch-secret']
    if (!secret || typeof given !== 'string' || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
      throw new HttpError(401, '발송 비밀이 맞지 않아요.')
    }
    send(res, 200, await dispatchNotices())
    return
  }

  throw new HttpError(404, '없는 주소예요.')
}

const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'
const server = createServer((req, res) => {
  handle(req, res).catch((error: unknown) => {
    const status = error instanceof HttpError ? error.status : 500
    const message = error instanceof HttpError ? error.message : '서버에서 처리하지 못했어요.'
    if (!res.headersSent) applyCors(req, res)
    if (!res.writableEnded) send(res, status, { error: message })
  })
})

server.listen(port, host, () => {
  console.log(`body literacy api http://${host}:${port}`)
})

const quietDispatch = () => void dispatchNotices().catch(() => {})
setTimeout(quietDispatch, 4000)
setInterval(quietDispatch, 60_000)
