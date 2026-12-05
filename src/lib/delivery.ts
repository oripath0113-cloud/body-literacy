export function adCopy(body: string, optOut: string) {
  const number = optOut.trim()
  let text = body.trim()
  if (!text) return ''
  if (!text.startsWith('(광고)')) text = `(광고) 바디문해력\n${text}`
  if (number && !text.includes(number)) text = `${text}\n무료수신거부 ${number}`
  return text
}

export function consentedIds(users: { id: string; advertising: boolean }[], ids: string[]) {
  const want = new Set(ids)
  const allowed: string[] = []
  const blocked: string[] = []
  for (const user of users) {
    if (!want.has(user.id)) continue
    if (user.advertising) allowed.push(user.id)
    else blocked.push(user.id)
  }
  return { allowed, blocked }
}
