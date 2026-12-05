import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { defaultContent, defaultSettings } from '../src/data/seed.ts'
import type { Coupon, Enrollment, Order, Product, ProofTemplate, User } from '../src/types.ts'

export interface Catalog {
  products: Product[]
  coupons: Coupon[]
  templates: ProofTemplate[]
  dailyTemplate: string
  remindTemplate: string
  doneTemplate: string
  buttonLabel: string
}

export interface PendingPayment {
  orderId: string
  userId: string
  productId: string
  couponCode: string
  amount: number
  discount: number
  orderName: string
  feedback?: boolean
  createdAt: number
}

export interface DeliveryRow {
  id: string
  userId: string
  name: string
  phone: string
  channel: string
  title: string
  body: string
  status: 'sent' | 'failed' | 'skipped'
  detail: string
  at: string
}

export interface SessionRow {
  id: string
  userId: string | null
  admin: boolean
  expires: number
}

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'server', 'data')
mkdirSync(dataDir, { recursive: true })
const database = new DatabaseSync(path.join(dataDir, 'app.sqlite'))
database.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS enrollments (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, json TEXT NOT NULL);
`)

function readValue<T>(sql: string, ...args: Array<string | number>): T | undefined {
  const row = database.prepare(sql).get(...args) as { json?: string; value?: string } | undefined
  const raw = row?.json ?? row?.value
  if (!raw) return undefined
  return JSON.parse(raw) as T
}

function writeRow(table: 'users' | 'orders' | 'enrollments' | 'sessions' | 'pending' | 'messages', id: string, value: unknown) {
  database.prepare(`INSERT INTO ${table} (id, json) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json`).run(id, JSON.stringify(value))
}

export function defaultCatalog(): Catalog {
  return {
    products: defaultContent.products,
    coupons: defaultContent.coupons,
    templates: defaultContent.templates,
    dailyTemplate: defaultSettings.dailyTemplate,
    remindTemplate: defaultSettings.remindTemplate,
    doneTemplate: defaultSettings.doneTemplate,
    buttonLabel: defaultSettings.buttonLabel,
  }
}

export function readCatalog(): Catalog {
  return readValue<Catalog>('SELECT value FROM kv WHERE key = ?', 'catalog') ?? defaultCatalog()
}

export function writeCatalog(catalog: Catalog) {
  database.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('catalog', JSON.stringify(catalog))
}

export function readPasswordHash(): string | undefined {
  const row = database.prepare('SELECT value FROM kv WHERE key = ?').get('admin_password') as { value?: string } | undefined
  return row?.value
}

export function writePasswordHash(hash: string) {
  database.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('admin_password', hash)
}

export function getUser(id: string) {
  return readValue<User>('SELECT json FROM users WHERE id = ?', id)
}

export function saveUser(user: User) {
  writeRow('users', user.id, user)
}

export function listUsers() {
  return (database.prepare('SELECT json FROM users').all() as { json: string }[]).map((row) => JSON.parse(row.json) as User)
}

export function findUser(kakaoId: string, phone: string) {
  return listUsers().find((user) => user.kakaoId === kakaoId || (phone && user.phone === phone))
}

export function getOrder(id: string) {
  return readValue<Order>('SELECT json FROM orders WHERE id = ?', id)
}

export function saveOrder(order: Order) {
  writeRow('orders', order.id, order)
}

export function listOrders() {
  return (database.prepare('SELECT json FROM orders').all() as { json: string }[]).map((row) => JSON.parse(row.json) as Order)
}

export function saveEnrollment(enrollment: Enrollment) {
  writeRow('enrollments', enrollment.id, enrollment)
}

export function listEnrollments() {
  return (database.prepare('SELECT json FROM enrollments').all() as { json: string }[]).map((row) => JSON.parse(row.json) as Enrollment)
}

export function getSession(id: string) {
  const session = readValue<SessionRow>('SELECT json FROM sessions WHERE id = ?', id)
  if (!session) return undefined
  if (session.expires < Date.now()) {
    database.prepare('DELETE FROM sessions WHERE id = ?').run(id)
    return undefined
  }
  return session
}

export function saveSession(session: SessionRow) {
  writeRow('sessions', session.id, session)
}

export function deleteSession(id: string) {
  database.prepare('DELETE FROM sessions WHERE id = ?').run(id)
}

export function savePending(pending: PendingPayment) {
  writeRow('pending', pending.orderId, pending)
}

export function getPending(id: string) {
  const pending = readValue<PendingPayment>('SELECT json FROM pending WHERE id = ?', id)
  if (!pending) return undefined
  if (Date.now() - pending.createdAt > 30 * 60 * 1000) {
    database.prepare('DELETE FROM pending WHERE id = ?').run(id)
    return undefined
  }
  return pending
}

export function deletePending(id: string) {
  database.prepare('DELETE FROM pending WHERE id = ?').run(id)
}

export function saveDelivery(row: DeliveryRow) {
  writeRow('messages', row.id, row)
}

export function getDelivery(id: string) {
  return readValue<DeliveryRow>('SELECT json FROM messages WHERE id = ?', id)
}

export function listDeliveries() {
  return (database.prepare('SELECT json FROM messages').all() as { json: string }[])
    .map((row) => JSON.parse(row.json) as DeliveryRow)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 100)
}
