const SECRET_RE = /^[a-zA-Z0-9_-]{6,64}$/

export function parseStartParam(raw: string | null | undefined): string | null {
  if (!raw) return null
  const match = /^r_([a-zA-Z0-9_-]{6,64})$/.exec(raw.trim())
  return match ? match[1] : null
}

export function parseInviteInput(input: string): string | null {
  const value = input.trim()
  if (!value) return null

  const direct = parseStartParam(value)
  if (direct) return direct

  if (SECRET_RE.test(value)) return value

  try {
    const url = new URL(value)
    const fromQuery = parseStartParam(url.searchParams.get('startapp'))
    if (fromQuery) return fromQuery
    const joinMatch = /\/join\/([a-zA-Z0-9_-]{6,64})/.exec(url.pathname)
    if (joinMatch) return joinMatch[1]
  } catch {
    // not a URL, fall through
  }

  const joinMatch = /\/join\/([a-zA-Z0-9_-]{6,64})/.exec(value)
  return joinMatch ? joinMatch[1] : null
}

export function inviteUrl(
  secret: string,
  botUsername?: string,
  appShortName?: string,
): string {
  if (botUsername && appShortName) {
    return `https://t.me/${botUsername}/${appShortName}?startapp=r_${secret}`
  }
  return webInviteUrl(secret)
}

export function webInviteUrl(secret: string): string {
  return `${window.location.origin}/join/${secret}`
}
