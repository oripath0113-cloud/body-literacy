export async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function publishedPasswordOk(password: string) {
  const base = import.meta.env.BASE_URL || './'
  try {
    const response = await fetch(`${base}admin-gate.json?t=${Date.now()}`)
    if (!response.ok) return false
    const data = (await response.json()) as { hash?: string }
    if (!data.hash) return false
    return (await sha256(password)) === data.hash
  } catch {
    return false
  }
}

export async function publishLocalPassword(password: string) {
  try {
    const response = await fetch('/__publish-admin-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    return response.ok
  } catch {
    return false
  }
}
