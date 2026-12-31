import { parseSpotifyUrl } from '../../shared/spotify-url.ts'

export interface SpotifyTrackMeta {
  title: string
  artist: string
}

const cache = new Map<string, SpotifyTrackMeta>()

export function isSpotifyUrl(value: string): boolean {
  return parseSpotifyUrl(value) !== null
}

export function normalizeSpotifyUrl(value: string): string | null {
  return parseSpotifyUrl(value)?.canonical ?? null
}

async function request(url: string): Promise<Response | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function readTitle(response: Response | null): Promise<SpotifyTrackMeta | null> {
  if (!response?.ok) return null
  try {
    const data = (await response.json()) as { title?: unknown; artist?: unknown }
    const title = typeof data.title === 'string' ? data.title.trim() : ''
    if (!title) return null
    return {
      title,
      artist: typeof data.artist === 'string' ? data.artist.trim() : '',
    }
  } catch {
    return null
  }
}

export async function fetchSpotifyMeta(value: string): Promise<SpotifyTrackMeta | null> {
  const parsed = parseSpotifyUrl(value)
  if (!parsed) return null

  const cached = cache.get(parsed.canonical)
  if (cached) return cached

  const proxied = await readTitle(
    await request(`/api/spotify?url=${encodeURIComponent(parsed.canonical)}`),
  )
  if (proxied) {
    cache.set(parsed.canonical, proxied)
    return proxied
  }

  // Прямой oEmbed работает без нашего прокси и отдаёт хотя бы название.
  const oembed = await readTitle(
    await request(`https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.canonical)}`),
  )
  if (oembed) {
    cache.set(parsed.canonical, oembed)
    return oembed
  }

  return null
}
