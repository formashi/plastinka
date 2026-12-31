import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { Backend } from '../data/backend'
import { describeError } from '../data/backend'
import { createBackend } from '../data'
import type { Profile } from '../lib/types'
import { initTelegram, isTelegram } from '../lib/telegram'
import { Vinyl } from '../components/Vinyl'
import { NameGate } from '../components/NameGate'

interface AppValue {
  backend: Backend
  profile: Profile
  telegram: boolean
  refreshProfile: () => Promise<void>
  setProfileName: (name: string) => Promise<void>
}

const AppContext = createContext<AppValue | null>(null)

export function useApp(): AppValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [backend] = useState<Backend>(createBackend)

  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    initTelegram()
  }, [])

  useEffect(() => {
    let alive = true
    setError(null)
    setProfile(null)
    backend
      .signIn()
      .then((next) => {
        if (alive) setProfile(next)
      })
      .catch((cause) => {
        if (alive) setError(describeError(cause))
      })
    return () => {
      alive = false
    }
  }, [backend, attempt])

  const refreshProfile = useCallback(async () => {
    const next = await backend.getProfile()
    setProfile(next)
  }, [backend])

  const setProfileName = useCallback(
    async (name: string) => {
      await backend.updateProfileName(name)
      const next = await backend.getProfile()
      setProfile(next)
    },
    [backend],
  )

  if (error) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-6 text-center">
        <Vinyl size={120} />
        <div>
          <h1 className="text-2xl">Не удалось открыть «Пластинку»</h1>
          <p className="mt-2 max-w-sm text-sm text-muted">{error}</p>
        </div>
        <button
          onClick={() => setAttempt((value) => value + 1)}
          className="rounded-full bg-amber px-6 py-3 text-sm font-medium text-amber-ink"
        >
          Попробовать снова
        </button>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 px-6">
        <div className="rise">
          <Vinyl size={148} />
        </div>
        <p className="text-xs uppercase tracking-[0.22em] text-muted">Пластинка</p>
      </div>
    )
  }

  const value: AppValue = {
    backend,
    profile,
    telegram: isTelegram(),
    refreshProfile,
    setProfileName,
  }

  const needsName = !profile.name || profile.name === 'Гость'

  return (
    <AppContext.Provider value={value}>
      {needsName ? <NameGate onSubmit={setProfileName} /> : children}
    </AppContext.Provider>
  )
}
