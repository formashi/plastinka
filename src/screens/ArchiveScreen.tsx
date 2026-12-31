import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { useRoom } from '../hooks/useRoom'
import { describeError } from '../data/backend'
import type { ArchiveEntry } from '../lib/types'
import { formatDate } from '../lib/format'
import { Button, Card, Chip, EmptyState, ErrorNote, Spinner } from '../components/ui'
import { Screen, TopBar } from '../components/Layout'
import { AccessError } from './RoomRedirect'
import { ChevronRight, Plus } from '../components/icons'

export function ArchiveScreen() {
  const { roomId } = useParams<{ roomId: string }>()
  const { backend } = useApp()
  const { view, error } = useRoom(roomId)
  const navigate = useNavigate()

  const [entries, setEntries] = useState<ArchiveEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!roomId) return
    let alive = true
    setLoading(true)
    backend
      .getArchive(roomId)
      .then((next) => {
        if (alive) setEntries(next)
      })
      .catch((cause) => {
        if (alive) setActionError(describeError(cause))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [backend, roomId])

  if (error) return <AccessError message={error} />
  if (!view) {
    return (
      <Screen className="flex min-h-[70dvh] items-center justify-center">
        <Spinner className="h-6 w-6 text-amber" />
      </Screen>
    )
  }

  const active = view.session

  async function startNew() {
    if (!roomId) return
    setBusy(true)
    setActionError(null)
    try {
      await backend.createEvening(roomId)
      navigate(`/room/${roomId}/lobby`)
    } catch (cause) {
      setActionError(describeError(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <TopBar
        onBack={() => navigate(`/room/${roomId}`)}
        title="Архив"
        subtitle={`Комната · ${view.room.secret.slice(0, 4).toUpperCase()}`}
        right={
          !active ? (
            <Button size="sm" variant="secondary" onClick={startNew} loading={busy}>
              <Plus size={15} />
              Вечер
            </Button>
          ) : undefined
        }
      />

      {actionError && <div className="mb-4"><ErrorNote>{actionError}</ErrorNote></div>}

      {active && (
        <Card className="mb-4 border-amber/25 bg-amber/5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[13.5px] font-medium">
                {active.evening.status === 'live' ? 'Вечер идёт прямо сейчас' : 'Открыто лобби'}
              </p>
              <p className="text-[12px] text-muted">Архив дополнится после завершения.</p>
            </div>
            <Button
              size="sm"
              onClick={() =>
                navigate(
                  active.evening.status === 'live'
                    ? `/room/${roomId}/live`
                    : `/room/${roomId}/lobby`,
                )
              }
            >
              Перейти
            </Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted">
          <Spinner /> Загружаем архив…
        </div>
      ) : entries.length === 0 ? (
        <EmptyState title="Архив пока пуст">
          Завершите первый вечер — и здесь появятся треки, реакции и заметки.
        </EmptyState>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => (
            <button
              key={entry.evening.id}
              type="button"
              onClick={() => navigate(`/room/${roomId}/archive/${entry.evening.id}`)}
              className="flex w-full items-center gap-3 rounded-2xl border border-line bg-panel/80 px-4 py-4 text-left transition hover:border-amber/35 active:scale-[0.995]"
            >
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-panel2 font-serif text-[15px] text-amber">
                {entry.itemCount}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">
                  {formatDate(entry.evening.finishedAt ?? entry.evening.createdAt)}
                </p>
                <p className="text-[11.5px] text-muted">
                  {entry.itemCount} {entry.itemCount === 1 ? 'трек' : 'треков'}
                </p>
              </div>
              <Chip tone="muted">архив</Chip>
              {entry.evening.mode === 'themed' && <Chip tone="amber">3 темы</Chip>}
              <ChevronRight className="text-muted" />
            </button>
          ))}
        </div>
      )}
    </Screen>
  )
}
