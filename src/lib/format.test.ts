import { describe, expect, it } from 'vitest'
import { estimatedMinutes, formatElapsed, plural } from './format'

describe('plural', () => {
  it('склоняет существительные', () => {
    expect(plural(1, 'трек', 'трека', 'треков')).toBe('трек')
    expect(plural(2, 'трек', 'трека', 'треков')).toBe('трека')
    expect(plural(5, 'трек', 'трека', 'треков')).toBe('треков')
    expect(plural(11, 'трек', 'трека', 'треков')).toBe('треков')
    expect(plural(21, 'трек', 'трека', 'треков')).toBe('трек')
  })
})

describe('estimatedMinutes', () => {
  it('считает по семь минут на трек', () => {
    expect(estimatedMinutes(0)).toBe(0)
    expect(estimatedMinutes(3)).toBe(21)
  })
})

describe('formatElapsed', () => {
  it('показывает минуты и секунды', () => {
    const start = new Date('2026-01-01T00:00:00.000Z').toISOString()
    const now = new Date('2026-01-01T00:01:05.000Z').getTime()
    expect(formatElapsed(start, now)).toBe('01:05')
  })

  it('не уходит в отрицательные значения', () => {
    const start = new Date('2026-01-01T00:00:10.000Z').toISOString()
    const now = new Date('2026-01-01T00:00:00.000Z').getTime()
    expect(formatElapsed(start, now)).toBe('00:00')
  })
})
