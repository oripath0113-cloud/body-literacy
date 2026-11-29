export type Media =
  | { type: 'youtube'; id: string }
  | { type: 'vimeo'; id: string }
  | { type: 'file'; url: string }
  | { type: 'unknown'; url: string }

export function assetUrl(url: string): string {
  const raw = url.trim()
  if (!raw || /^(https?:|data:|blob:)/i.test(raw)) return raw
  const base = import.meta.env.BASE_URL || './'
  return `${base}${raw.replace(/^\//, '')}`
}

export function parseMedia(input: string): Media {
  const raw = input.trim()
  if (!raw) return { type: 'unknown', url: raw }
  if (/^(blob:|data:video\/)/.test(raw)) return { type: 'file', url: raw }

  let url: URL
  try {
    url = new URL(raw, 'https://bodyliteracy.local')
  } catch {
    return { type: 'unknown', url: raw }
  }

  if (/\.(mp4|webm|ogg)$/i.test(url.pathname)) return { type: 'file', url: raw }

  const host = url.hostname.replace(/^www\./, '')
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    if (id) return { type: 'youtube', id }
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v')
    if (v) return { type: 'youtube', id: v }
    const parts = url.pathname.split('/').filter(Boolean)
    const marker = parts.findIndex((part) => part === 'embed' || part === 'shorts' || part === 'live')
    if (marker >= 0 && parts[marker + 1]) return { type: 'youtube', id: parts[marker + 1] }
  }
  if (host === 'vimeo.com') {
    const id = url.pathname.split('/').filter(Boolean).reverse().find((part) => /^\d+$/.test(part))
    if (id) return { type: 'vimeo', id }
  }
  if (host === 'player.vimeo.com') {
    const id = url.pathname.split('/').filter(Boolean).pop()
    if (id && /^\d+$/.test(id)) return { type: 'vimeo', id }
  }
  return { type: 'unknown', url: raw }
}
