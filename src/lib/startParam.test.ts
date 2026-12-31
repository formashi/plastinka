import { describe, expect, it } from 'vitest'
import { parseInviteInput, parseStartParam } from './startParam'

describe('parseStartParam', () => {
  it('извлекает секрет из startapp', () => {
    expect(parseStartParam('r_abc123def456')).toBe('abc123def456')
  })

  it('игнорирует посторонние значения', () => {
    expect(parseStartParam('hello')).toBeNull()
    expect(parseStartParam('')).toBeNull()
    expect(parseStartParam(null)).toBeNull()
    expect(parseStartParam('r_')).toBeNull()
  })
})

describe('parseInviteInput', () => {
  const secret = 'abc123def456'

  it('принимает код', () => {
    expect(parseInviteInput(secret)).toBe(secret)
  })

  it('принимает telegram-ссылку', () => {
    expect(parseInviteInput(`https://t.me/plastinka_bot/app?startapp=r_${secret}`)).toBe(secret)
  })

  it('принимает веб-ссылку', () => {
    expect(parseInviteInput(`https://example.com/join/${secret}`)).toBe(secret)
  })

  it('возвращает null для мусора', () => {
    expect(parseInviteInput('просто текст')).toBeNull()
    expect(parseInviteInput('')).toBeNull()
  })
})
