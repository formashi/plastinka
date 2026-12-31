import { describe, expect, it } from 'vitest'
import { AVATAR_VARIANTS, avatarSeed, avatarVariant } from './avatar'

describe('avatarVariant', () => {
  it('стабилен для одного и того же seed', () => {
    const seed = 'tg-123456789'
    expect(avatarVariant(seed)).toBe(avatarVariant(seed))
  })

  it('всегда попадает в диапазон 0–9', () => {
    for (let index = 0; index < 500; index += 1) {
      const variant = avatarVariant(`user-${index}`)
      expect(variant).toBeGreaterThanOrEqual(0)
      expect(variant).toBeLessThan(AVATAR_VARIANTS.length)
    }
  })

  it('покрывает все 10 вариантов', () => {
    const seen = new Set<number>()
    for (let index = 0; index < 5000; index += 1) {
      seen.add(avatarVariant(`tg-${index}`))
    }
    expect(seen.size).toBe(AVATAR_VARIANTS.length)
  })
})

describe('avatarSeed', () => {
  it('предпочитает Telegram id', () => {
    expect(avatarSeed({ id: 'abc', tgId: 42 })).toBe('tg-42')
  })

  it('использует внутренний id, если Telegram id нет', () => {
    expect(avatarSeed({ id: 'abc', tgId: null })).toBe('abc')
  })
})
