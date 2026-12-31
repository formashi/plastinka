import { describe, expect, it } from 'vitest'
import {
  ROUNDS_PER_THEMED_EVENING,
  THEME_POOL,
  pickThemes,
} from './themes'

describe('THEME_POOL', () => {
  it('содержит 30 тем и нужное число раундов', () => {
    expect(THEME_POOL).toHaveLength(30)
    expect(ROUNDS_PER_THEMED_EVENING).toBe(3)
  })

  it('без завершающей пунктуации и без повторов', () => {
    expect(new Set(THEME_POOL).size).toBe(THEME_POOL.length)
    THEME_POOL.forEach((theme) => {
      expect(theme.trim()).toBe(theme)
      expect(theme).not.toMatch(/[.!?…,;:]\s*$/)
    })
  })
})

describe('pickThemes', () => {
  it('выбирает три разные темы из пула', () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const themes = pickThemes()
      expect(themes).toHaveLength(3)
      expect(new Set(themes).size).toBe(3)
      themes.forEach((theme) => expect(THEME_POOL).toContain(theme))
    }
  })

  it('умеет отдать больше трёх тем', () => {
    expect(pickThemes(10)).toHaveLength(10)
    expect(new Set(pickThemes(10)).size).toBe(10)
  })

  it('падает, если тем больше, чем есть', () => {
    expect(() => pickThemes(THEME_POOL.length + 1)).toThrow()
  })
})
