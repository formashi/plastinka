const START = { month: 11, day: 20 }
const END = { month: 0, day: 14 }

export function inNewYearWindow(now: Date): boolean {
  const month = now.getMonth()
  const day = now.getDate()
  if (month === START.month) return day >= START.day
  if (month === END.month) return day <= END.day
  return false
}

export function isNewYearSeason(now = new Date()): boolean {
  const flag = import.meta.env.VITE_NEW_YEAR
  if (flag === 'off') return false
  if (flag === 'on') return true
  return inNewYearWindow(now)
}
