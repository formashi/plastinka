export const SPOTIFY_KINDS = ['track', 'album', 'playlist', 'episode'] as const

export type SpotifyKind = (typeof SPOTIFY_KINDS)[number]

export interface ParsedSpotifyUrl {
  kind: SpotifyKind | 'short'
  id: string
  canonical: string
}

const LONG_HOSTS = new Set(['open.spotify.com', 'play.spotify.com'])
const SHORT_HOSTS = new Set(['spotify.link', 'spotify.app.link'])
const ID_RE = /^[A-Za-z0-9]{16,40}$/

export function parseSpotifyUrl(input: string): ParsedSpotifyUrl | null {
  const raw = input.trim()
  if (!raw) return null

  const uri = /^spotify:(track|album|playlist|episode):([A-Za-z0-9]{16,40})$/i.exec(raw)
  if (uri) {
    const kind = uri[1].toLowerCase() as SpotifyKind
    return {
      kind,
      id: uri[2],
      canonical: `https://open.spotify.com/${kind}/${uri[2]}`,
    }
  }

  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase()
  if (SHORT_HOSTS.has(host)) {
    return { kind: 'short', id: '', canonical: url.toString() }
  }
  if (!LONG_HOSTS.has(host)) return null

  const parts = url.pathname.split('/').filter(Boolean)
  while (parts.length > 0 && (parts[0] === 'embed' || parts[0].startsWith('intl-'))) {
    parts.shift()
  }

  const kindRaw = (parts[0] ?? '').toLowerCase()
  const id = parts[1] ?? ''
  if (!(SPOTIFY_KINDS as readonly string[]).includes(kindRaw)) return null
  if (!ID_RE.test(id)) return null

  const kind = kindRaw as SpotifyKind
  return {
    kind,
    id,
    canonical: `https://open.spotify.com/${kind}/${id}`,
  }
}
