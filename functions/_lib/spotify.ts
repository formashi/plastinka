import { parseSpotifyUrl, type SpotifyKind } from '../../shared/spotify-url.ts'

export interface SpotifyMeta {
  title: string
  artist: string
}

const USER_AGENT = 'Mozilla/5.0 (compatible; PlastinkaBot/1.0; +https://t.me/)'

const CACHE_TTL = 60 * 60 * 1000
const cache = new Map<string, { at: number; value: SpotifyMeta | null }>()

async function fetchPage(url: string): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    return await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
      },
    })
  } finally {
    clearTimeout(timer)
  }
}

function remember(key: string, value: SpotifyMeta | null): SpotifyMeta | null {
  cache.set(key, { at: Date.now(), value })
  return value
}

export async function lookupSpotify(input: string): Promise<SpotifyMeta | null> {
  const parsed = parseSpotifyUrl(input)
  if (!parsed) return null

  const cached = cache.get(parsed.canonical)
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.value

  let kind: SpotifyKind = parsed.kind === 'short' ? 'track' : parsed.kind
  let html = ''

  try {
    if (parsed.kind === 'short') {
      const response = await fetchPage(parsed.canonical)
      if (!response.ok) return remember(parsed.canonical, null)

      const finalUrl = parseSpotifyUrl(response.url)
      if (!finalUrl || finalUrl.kind === 'short') {
        return remember(parsed.canonical, null)
      }
      kind = finalUrl.kind
      html = await response.text()
    } else {
      const response = await fetchPage(
        `https://open.spotify.com/${parsed.kind}/${parsed.id}`,
      )
      if (!response.ok) return remember(parsed.canonical, null)
      html = await response.text()
    }
  } catch {
    return remember(parsed.canonical, null)
  }

  return remember(parsed.canonical, parseMeta(html, kind))
}

function parseMeta(html: string, kind: SpotifyKind): SpotifyMeta | null {
  const title = metaContent(html, 'og:title')
  if (!title) return null

  let artist = ''
  if (kind === 'track' || kind === 'album' || kind === 'episode') {
    const description = metaContent(html, 'og:description') ?? ''
    const first = description.split('·')[0]?.trim() ?? ''
    if (first && !/^(song|album|single|ep|compilation|podcast episode)$/i.test(first)) {
      artist = first
    }
  }

  return {
    title: decodeEntities(title),
    artist: decodeEntities(artist),
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function metaContent(html: string, property: string): string | null {
  const name = escapeRegExp(property)
  const forward = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`,
    'i',
  )
  const reverse = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,
    'i',
  )
  return forward.exec(html)?.[1] ?? reverse.exec(html)?.[1] ?? null
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&#x0*27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
}
