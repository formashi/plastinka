import { describe, expect, it } from 'vitest'
import { inNewYearWindow } from './season'

const at = (iso: string) => new Date(`${iso}T12:00:00`)

describe('inNewYearWindow', () => {
  it('выключает оформление до 20 декабря', () => {
    expect(inNewYearWindow(at('2026-12-19'))).toBe(false)
    expect(inNewYearWindow(at('2026-06-01'))).toBe(false)
  })

  it('держит окно с 20 декабря по 14 января', () => {
    expect(inNewYearWindow(at('2026-12-20'))).toBe(true)
    expect(inNewYearWindow(at('2026-12-31'))).toBe(true)
    expect(inNewYearWindow(at('2027-01-01'))).toBe(true)
    expect(inNewYearWindow(at('2027-01-14'))).toBe(true)
  })

  it('выключает оформление после 14 января', () => {
    expect(inNewYearWindow(at('2027-01-15'))).toBe(false)
    expect(inNewYearWindow(at('2027-02-01'))).toBe(false)
  })
})
