import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../state/AppContext'
import { describeError } from '../data/backend'
import type { RoomView } from '../lib/types'

export function useRoom(roomId: string | undefined) {
  const { backend } = useApp()
  const [view, setView] = useState<RoomView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  const inFlight = useRef(false)
  const pending = useRef(false)

  const load = useCallback(
    async (silent = false) => {
      if (!roomId) {
        setLoading(false)
        return
      }
      if (inFlight.current) {
        pending.current = true
        return
      }
      inFlight.current = true
      try {
        do {
          pending.current = false
          if (!silent) setLoading(true)
          const next = await backend.getRoom(roomId)
          if (alive.current) {
            setView(next)
            setError(null)
          }
        } while (pending.current && alive.current)
      } catch (cause) {
        if (alive.current) setError(describeError(cause))
      } finally {
        inFlight.current = false
        if (alive.current) setLoading(false)
      }
    },
    [backend, roomId],
  )

  useEffect(() => {
    alive.current = true
    void load()
    if (!roomId) return
    const unsubscribe = backend.subscribeRoom(roomId, () => {
      void load(true)
    })

    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)

    return () => {
      alive.current = false
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [backend, roomId, load])

  return { view, loading, error, reload: load }
}

export function usePresence(roomId: string | undefined): Set<string> {
  const { backend } = useApp()
  const [online, setOnline] = useState<string[]>([])

  useEffect(() => {
    if (!roomId) return
    return backend.subscribePresence(roomId, setOnline)
  }, [backend, roomId])

  return new Set(online)
}

export function useNow(active: boolean, interval = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), interval)
    return () => window.clearInterval(id)
  }, [active, interval])
  return now
}
