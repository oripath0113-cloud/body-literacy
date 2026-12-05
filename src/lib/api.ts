export interface Health {
  ok: boolean
  payapp: boolean
  kakao: boolean
  messages: boolean
}

export interface Delivery {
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

function origin() {
  const configured = import.meta.env.VITE_API_URL
  if (configured) return configured.replace(/\/$/, '')
  if (import.meta.env.DEV) return 'http://127.0.0.1:8787'
  return ''
}

export function apiOrigin() {
  return origin()
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  return apiAt(origin(), path, init)
}

export async function apiAt<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      'x-body-literacy': '1',
      ...(init?.headers || {}),
    },
  })
  const data = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) throw new ApiError(data.error || '요청이 거절됐어요.', response.status)
  return data as T
}

export async function apiReady(): Promise<Health | null> {
  try {
    const response = await fetch(`${origin()}/api/health`, { credentials: 'include' })
    if (!response.ok) return null
    return (await response.json()) as Health
  } catch {
    return null
  }
}

export async function loginAdmin(password: string): Promise<'ok' | 'bad' | 'offline'> {
  try {
    const response = await fetch(`${origin()}/api/admin/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json', 'x-body-literacy': '1' },
      body: JSON.stringify({ password }),
    })
    if (response.status === 401) return 'bad'
    if (!response.ok) return 'offline'
    return 'ok'
  } catch {
    return 'offline'
  }
}
