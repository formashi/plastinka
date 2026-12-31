import { describe, expect, it } from 'vitest'
import { parseSpotifyUrl } from './spotify-url'

const id = '4cOdK2wGLETKBW3PvgPWqT'

describe('parseSpotifyUrl', () => {
  it('понимает обычную ссылку на трек', () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/track/${id}?si=abc`)).toEqual({
      kind: 'track',
      id,
      canonical: `https://open.spotify.com/track/${id}`,
    })
  })

  it('убирает локаль и embed', () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/intl-ru/track/${id}`)?.canonical).toBe(
      `https://open.spotify.com/track/${id}`,
    )
    expect(parseSpotifyUrl(`https://open.spotify.com/embed/track/${id}`)?.kind).toBe('track')
  })

  it('понимает альбом и плейлист', () => {
    expect(parseSpotifyUrl(`open.spotify.com/album/${id}`)?.kind).toBe('album')
    expect(parseSpotifyUrl(`https://open.spotify.com/playlist/${id}`)?.kind).toBe('playlist')
  })

  it('понимает spotify: URI', () => {
    expect(parseSpotifyUrl(`spotify:track:${id}`)?.canonical).toBe(
      `https://open.spotify.com/track/${id}`,
    )
  })

  it('понимает короткие ссылки', () => {
    expect(parseSpotifyUrl('https://spotify.link/abc123')?.kind).toBe('short')
  })

  it('отклоняет чужие ссылки', () => {
    expect(parseSpotifyUrl('https://music.apple.com/track/1')).toBeNull()
    expect(parseSpotifyUrl('https://open.spotify.com/track/short')).toBeNull()
    expect(parseSpotifyUrl('')).toBeNull()
  })
})
