interface TelegramUser {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
}

interface TelegramWebApp {
  initData: string
  initDataUnsafe?: {
    user?: TelegramUser
    start_param?: string
  }
  colorScheme: 'light' | 'dark'
  ready(): void
  expand(): void
  setHeaderColor(color: string): void
  setBackgroundColor(color: string): void
  disableVerticalSwipes?(): void
  enableClosingConfirmation?(): void
  disableClosingConfirmation?(): void
  openLink(url: string, options?: { try_instant_view?: boolean }): void
  openTelegramLink(url: string): void
  BackButton: {
    show(): void
    hide(): void
    onClick(callback: () => void): void
    offClick(callback: () => void): void
  }
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void
    notificationOccurred(type: 'error' | 'success' | 'warning'): void
    selectionChanged(): void
  }
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

export function getTelegram(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null
  return window.Telegram?.WebApp ?? null
}

export function isTelegram(): boolean {
  return Boolean(getTelegram()?.initData)
}

export interface TelegramIdentity {
  tgId: number
  name: string
  username: string | null
  photoUrl: string | null
}

export function telegramIdentity(): TelegramIdentity | null {
  const tg = getTelegram()
  const user = tg?.initDataUnsafe?.user
  if (!user) return null
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ')
  return {
    tgId: user.id,
    name: name || user.username || 'Гость',
    username: user.username ?? null,
    photoUrl: user.photo_url ?? null,
  }
}

export function telegramInitData(): string {
  return getTelegram()?.initData ?? ''
}

export function telegramStartParam(): string | null {
  const tg = getTelegram()
  return tg?.initDataUnsafe?.start_param ?? null
}

export function initTelegram(): void {
  const tg = getTelegram()
  const scheme =
    tg?.colorScheme ??
    (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark')

  document.documentElement.dataset.theme = scheme
  const color = scheme === 'light' ? '#f6efe5' : '#14100d'
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', color)

  if (!tg) return
  try {
    tg.ready()
    tg.expand()
    tg.disableVerticalSwipes?.()
    tg.setHeaderColor(color)
    tg.setBackgroundColor(color)
  } catch {
    // старые версии клиента — молча продолжаем
  }
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light'): void {
  try {
    getTelegram()?.HapticFeedback?.impactOccurred(style)
  } catch {
    // ignore
  }
}

export function hapticNotify(type: 'error' | 'success' | 'warning'): void {
  try {
    getTelegram()?.HapticFeedback?.notificationOccurred(type)
  } catch {
    // ignore
  }
}

export function openExternal(url: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    const tg = getTelegram()
    if (tg) tg.openLink(parsed.toString())
    else window.open(parsed.toString(), '_blank', 'noopener,noreferrer')
    return true
  } catch {
    return false
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function shareInvite(url: string, text: string): void {
  const tg = getTelegram()
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`
  if (tg) {
    tg.openTelegramLink(share)
    return
  }
  if (navigator.share) {
    void navigator.share({ url, text })
    return
  }
  void copyText(`${text} ${url}`)
}

export function bindBackButton(handler: () => void): () => void {
  const tg = getTelegram()
  if (!tg) return () => undefined
  const wrapped = () => handler()
  try {
    tg.BackButton.show()
    tg.BackButton.onClick(wrapped)
  } catch {
    return () => undefined
  }
  return () => {
    try {
      tg.BackButton.offClick(wrapped)
      tg.BackButton.hide()
    } catch {
      // ignore
    }
  }
}

export function setClosingConfirmation(enabled: boolean): void {
  const tg = getTelegram()
  try {
    if (enabled) tg?.enableClosingConfirmation?.()
    else tg?.disableClosingConfirmation?.()
  } catch {
    // ignore
  }
}
