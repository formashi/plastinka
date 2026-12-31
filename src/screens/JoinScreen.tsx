import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { describeError } from '../data/backend'
import { Button, ErrorNote } from '../components/ui'
import { Screen } from '../components/Layout'
import { Vinyl } from '../components/Vinyl'

export function JoinScreen() {
  const { secret } = useParams<{ secret: string }>()
  const { backend } = useApp()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!secret) return
    let alive = true
    setError(null)
    backend
      .joinRoom(secret)
      .then((room) => {
        if (alive) navigate(`/room/${room.id}`, { replace: true })
      })
      .catch((cause) => {
        if (alive) setError(describeError(cause))
      })
    return () => {
      alive = false
    }
  }, [backend, secret, navigate, attempt])

  return (
    <Screen className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
      <Vinyl size={128} spinning={!error} />
      {error ? (
        <div className="mt-6 w-full max-w-sm space-y-4">
          <h1 className="text-2xl">Не получилось войти</h1>
          <ErrorNote>{error}</ErrorNote>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Попробовать снова
            </Button>
            <Button className="flex-1" onClick={() => navigate('/', { replace: true })}>
              На главную
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-6 text-sm text-muted">Открываем комнату…</p>
      )}
    </Screen>
  )
}
