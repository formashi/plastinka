import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { describeError } from '../data/backend'
import type { EveningMode, RoomSummary } from '../lib/types'
import { formatShortDate } from '../lib/format'
import { parseInviteInput } from '../lib/startParam'
import { pickThemes } from '../content/themes'
import { Button, Card, ErrorNote, Input, Modal, Spinner } from '../components/ui'
import { Screen, TopBar } from '../components/Layout'
import { Vinyl } from '../components/Vinyl'
import { ChevronRight, Disc, Plus, Send, Users } from '../components/icons'
import { Avatar } from '../components/Avatar'
import { avatarSeed } from '../lib/avatar'
import { APP_VERSION, BUILD_LABEL } from '../lib/version'
import { isNewYearSeason } from '../lib/season'
import { Snowfall } from '../components/Snowfall'

const statusCopy: Record<string, string> = {
  lobby: 'лобби',
  live: 'идёт вечер',
  finished: 'завершён',
}

export function HomeScreen() {
  const { backend, profile, telegram, setProfileName } = useApp()
  const navigate = useNavigate()
  const [rooms, setRooms] = useState<RoomSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [joinValue, setJoinValue] = useState('')
  const [joining, setJoining] = useState(false)
  const [nameOpen, setNameOpen] = useState(false)
  const [nameValue, setNameValue] = useState(profile.name)
  const [nameBusy, setNameBusy] = useState(false)

  useEffect(() => {
    let alive = true
    backend
      .listRooms()
      .then((next) => {
        if (alive) setRooms(next)
      })
      .catch((cause) => {
        if (alive) setError(describeError(cause))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [backend])

  async function createRoom(mode: EveningMode = 'classic') {
    setError(null)
    setCreating(true)
    try {
      const room = await backend.createRoom(
        mode === 'themed'
          ? { mode, themes: pickThemes() }
          : { mode },
      )
      navigate(`/room/${room.id}/lobby`)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setCreating(false)
    }
  }

  async function join() {
    setError(null)
    const raw = joinValue.trim()
    if (raw.length > 0 && raw.length < 6) {
      setError('Это короткий ярлык комнаты. Нужен полный код из ссылки-приглашения.')
      return
    }
    const secret = parseInviteInput(raw)
    if (!secret) {
      setError('Вставьте ссылку-приглашение или полный код комнаты (24 символа).')
      return
    }
    setJoining(true)
    try {
      const room = await backend.joinRoom(secret)
      navigate(`/room/${room.id}/lobby`)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setJoining(false)
    }
  }

  async function saveName() {
    if (!nameValue.trim()) return
    setNameBusy(true)
    try {
      await setProfileName(nameValue)
      setNameOpen(false)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setNameBusy(false)
    }
  }

  const festive = isNewYearSeason()

  return (
    <Screen>
      {festive && <Snowfall />}
      <TopBar
        subtitle={telegram ? 'Telegram Mini App' : 'Веб-версия'}
        right={
          <button
            type="button"
            onClick={() => setNameOpen(true)}
            className="flex items-center gap-2 rounded-full border border-line bg-panel/70 py-1 pl-1 pr-3 text-[12px] text-muted transition hover:text-ink"
          >
            <Avatar seed={avatarSeed(profile)} name={profile.name} size={28} />
            {profile.name}
          </button>
        }
      />

      <section className="mt-2 flex flex-col items-center text-center">
        <Vinyl size={132} spinning waves />
        <h1 className="relative z-10 mt-6 text-[34px] leading-[1.05] tracking-tight">Пластинка</h1>
        <p className="relative z-10 mt-2 max-w-[32ch] text-balance text-[13.5px] leading-relaxed text-muted">
          Вечер-разбор треков для тех, кто далеко. Будьте на связи в удобном приложении и слушайте вместе.
        </p>
      </section>

      <button
        type="button"
        onClick={() => navigate('/rules')}
        className="mt-6 flex w-full items-center gap-3 rounded-2xl border border-line bg-panel/70 px-4 py-4 text-left transition hover:border-amber/40 active:scale-[0.995]"
      >
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber/10 text-amber">
          <Users size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-medium">Прежде чем начать</p>
          <p className="text-[11.5px] leading-snug text-muted">
            Простые правила вечера — без оценок и неловкости
          </p>
        </div>
        <ChevronRight className="shrink-0 text-muted" />
      </button>

      {error && <div className="mt-5"><ErrorNote>{error}</ErrorNote></div>}

      <Card className="mt-6 space-y-5">
        <div>
          <p className="font-serif text-xl">Создать вечер</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            Вы станете владельцем комнаты и получите ссылку-приглашение для остальных.
          </p>
          <Button
            className="mt-3 w-full"
            onClick={() => void createRoom('classic')}
            loading={creating}
            disabled={creating}
          >
            <Plus size={18} />
            Вечер историй
          </Button>
          <Button
            className="mt-2 w-full"
            variant="secondary"
            onClick={() => void createRoom('themed')}
            loading={creating}
            disabled={creating}
          >
            <Disc size={18} />
            Вечер по темам
          </Button>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            Вечер историй: каждый приносит три трека с историей, один ведёт — остальные слушают.
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Тематический вечер: «Пластинка» даёт 3 случайные темы, вы приносите по одному треку
            в каждую. Темы не меняются.
          </p>
        </div>

        <div className="h-px bg-line" />

        <div>
          <p className="font-serif text-xl">Присоединиться</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">
            Вставьте ссылку-приглашение или полный код комнаты.
          </p>
          <div className="mt-3 flex gap-2">
            <Input
              value={joinValue}
              onChange={(event) => setJoinValue(event.target.value)}
              placeholder="Ссылка-приглашение или код"
              onKeyDown={(event) => {
                if (event.key === 'Enter') void join()
              }}
            />
            <Button variant="secondary" onClick={join} loading={joining}>
              <Send size={17} />
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            Полный код — 24 символа. Короткая подпись в шапке комнаты не подойдёт.
          </p>
        </div>
      </Card>

      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Мои комнаты
          </h2>
          {backend.kind === 'demo' && (
            <span className="text-[10px] uppercase tracking-[0.14em] text-amber/80">демо</span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted">
            <Spinner /> Загружаем комнаты…
          </div>
        ) : rooms.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-[13px] text-muted">
            Пока пусто. Создайте первую комнату — это займёт секунду.
          </p>
        ) : (
          <div className="space-y-2.5">
            {rooms.map((summary) => (
              <button
                key={summary.room.id}
                type="button"
                onClick={() => navigate(`/room/${summary.room.id}`)}
                className="flex w-full items-center gap-3 rounded-2xl border border-line bg-panel/80 px-4 py-3.5 text-left transition hover:border-amber/35 active:scale-[0.995]"
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber/12 text-amber">
                  <Vinyl size={26} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium">Комната</p>
                  <p className="text-[11.5px] text-muted">
                    {summary.lastEvening
                      ? `${statusCopy[summary.lastEvening.status] ?? ''} · ${formatShortDate(
                          summary.lastEvening.finishedAt ?? summary.lastEvening.createdAt,
                        )}`
                      : 'без вечеров'}
                    {summary.finishedCount > 0 && ` · ${summary.finishedCount} в архиве`}
                  </p>
                </div>
                <ChevronRight className="text-muted" />
              </button>
            ))}
          </div>
        )}
      </section>

      <p className="mt-8 text-center text-[11px] leading-relaxed text-muted/70">
        {backend.kind === 'demo'
          ? 'Демо-режим: данные хранятся только в этом браузере. Откройте вторую вкладку, чтобы сыграть за второго участника.'
          : 'Данные комнаты доступны только её участникам.'}
      </p>

      <p className="mt-1 text-center text-[11px] text-muted/50">
        Пластинка {APP_VERSION}
        {BUILD_LABEL && ` · собрано ${BUILD_LABEL}`}
      </p>

      <Modal open={nameOpen} onClose={() => setNameOpen(false)} title="Ваше имя">
        <div className="space-y-4">
          <Input
            value={nameValue}
            onChange={(event) => setNameValue(event.target.value)}
            placeholder="Ваше имя"
            maxLength={40}
            autoFocus
          />
          <Button className="w-full" onClick={saveName} loading={nameBusy} disabled={!nameValue.trim()}>
            Сохранить
          </Button>
        </div>
      </Modal>
    </Screen>
  )
}
