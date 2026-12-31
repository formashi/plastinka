import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { usePresence, useRoom } from '../hooks/useRoom'
import { describeError } from '../data/backend'
import type { EveningMode, ItemInput, TrackItem } from '../lib/types'
import { estimatedMinutes, formatDate, plural } from '../lib/format'
import { inviteUrl, webInviteUrl } from '../lib/startParam'
import { copyText, shareInvite } from '../lib/telegram'
import { pickThemes } from '../content/themes'
import { CLASSIC_TRACKS } from '../content/tracks'
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorNote,
  Modal,
  SectionLabel,
  Spinner,
  Toast,
} from '../components/ui'
import { Screen, StickyBar, TopBar } from '../components/Layout'
import { AccessError } from './RoomRedirect'
import { TrackForm } from '../components/TrackForm'
import { Avatar } from '../components/Avatar'
import { avatarSeed } from '../lib/avatar'
import { cn } from '../lib/cn'
import {
  Check,
  ChevronRight,
  Copy,
  Crown,
  Disc,
  Pencil,
  Plus,
  Share,
  Trash,
} from '../components/icons'

export function LobbyScreen() {
  const { roomId } = useParams<{ roomId: string }>()
  const { backend, profile } = useApp()
  const { view, error, reload } = useRoom(roomId)
  const online = usePresence(roomId)
  const navigate = useNavigate()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TrackItem | null>(null)
  const [themeId, setThemeId] = useState<string | null>(null)
  const [themePrompt, setThemePrompt] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [copied, setCopied] = useState<'telegram' | 'web' | 'code' | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  if (error) return <AccessError message={error} />
  if (!view) {
    return (
      <Screen className="flex min-h-[70dvh] items-center justify-center">
        <Spinner className="h-6 w-6 text-amber" />
      </Screen>
    )
  }
  if (view.session?.evening.status === 'live') {
    return <Navigate to={`/room/${roomId}/live`} replace />
  }

  const { room, members, session } = view
  const themed = session?.evening.mode === 'themed'
  const themes = session?.themes ?? []
  const myItems = session?.items.filter((item) => item.ownerId === profile.id) ?? []
  const cards = session?.cards ?? []
  const myCards = cards.filter((card) => card.ownerId === profile.id)
  const myMember = session?.eveningMembers.find((member) => member.userId === profile.id)
  const isOwner = room.ownerId === profile.id

  const allJoined = Boolean(session) && members.length >= 2 && session!.eveningMembers.length >= members.length
  const everyoneHasThemeTracks =
    themes.length === 3 &&
    members.length > 0 &&
    members.every((member) =>
      themes.every((theme) =>
        cards.some((card) => card.ownerId === member.userId && card.themeId === theme.id),
      ),
    )
  const everyoneHasTrack = themed
    ? everyoneHasThemeTracks
    : members.length > 0 &&
      members.every(
        (member) =>
          cards.filter((card) => card.ownerId === member.userId).length === CLASSIC_TRACKS,
      )
  const myTrackCount = themed
    ? themes.filter((theme) =>
        cards.some((card) => card.ownerId === profile.id && card.themeId === theme.id),
      ).length
    : myCards.length
  const myTrackGoal = themed ? Math.max(themes.length, 1) : CLASSIC_TRACKS
  const myTracksComplete = myTrackCount >= myTrackGoal
  const myTracksMissing = Math.max(0, myTrackGoal - myTrackCount)
  const allReady = Boolean(session) && session!.eveningMembers.length > 0 && session!.eveningMembers.every((member) => member.ready)
  const canStart = Boolean(session?.evening.status === 'lobby' && allJoined && everyoneHasTrack && allReady)

  const startHint =
    members.length < 2
      ? 'Пригласите хотя бы одного участника.'
      : !allJoined
        ? 'Ждём, пока все откроют комнату.'
        : !everyoneHasTrack
          ? themed
            ? 'У каждого должен быть по треку в каждой теме.'
            : 'У каждого должно быть ровно три трека.'
          : !allReady
            ? 'Все должны отметить готовность.'
            : 'Можно начинать.'

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key)
    setActionError(null)
    try {
      await action()
      await reload(true)
    } catch (cause) {
      setActionError(describeError(cause))
    } finally {
      setBusy(null)
    }
  }

  function openAdd(id: string | null = null, prompt: string | null = null) {
    setEditing(null)
    setThemeId(id)
    setThemePrompt(prompt)
    setFormOpen(true)
  }

  function openEdit(item: TrackItem) {
    setEditing(item)
    setThemeId(item.themeId)
    setThemePrompt(themes.find((theme) => theme.id === item.themeId)?.prompt ?? null)
    setFormOpen(true)
  }

  async function submitTrack(input: ItemInput) {
    if (!session) return
    if (editing) await backend.updateItem(editing.id, input)
    else await backend.addItem(session.evening.id, input, themed ? themeId : null)
    await reload(true)
  }

  async function start() {
    if (!session) return
    await run('start', async () => {
      await backend.startEvening(session.evening.id)
      navigate(`/room/${room.id}/live`)
    })
  }

  async function createEvening(mode: EveningMode = 'classic') {
    await run('create', () =>
      backend.createEvening(
        room.id,
        mode === 'themed' ? { mode, themes: pickThemes() } : { mode },
      ),
    )
  }

  async function copyValue(kind: 'telegram' | 'web' | 'code', value: string) {
    const ok = await copyText(value)
    setCopied(ok ? kind : null)
    if (ok) {
      window.setTimeout(() => {
        setCopied((current) => (current === kind ? null : current))
      }, 1800)
    }
  }

  const botUsername = import.meta.env.VITE_BOT_USERNAME
  const appShortName = import.meta.env.VITE_APP_SHORT_NAME
  const telegramLink =
    botUsername && appShortName ? inviteUrl(room.secret, botUsername, appShortName) : null
  const webLink = webInviteUrl(room.secret)
  const shareLink = telegramLink ?? webLink

  return (
    <Screen>
      <TopBar
        onBack={() => navigate('/')}
        title="Комната"
        subtitle={`${members.length} из ${room.maxMembers} участников`}
        right={
          <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
            <Share size={15} />
            Пригласить
          </Button>
        }
      />

      {actionError && <div className="mb-4"><ErrorNote>{actionError}</ErrorNote></div>}

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <SectionLabel>Участники</SectionLabel>
          <Chip tone="muted">{members.length}/{room.maxMembers}</Chip>
        </div>
        <ul className="space-y-2">
          {members.map((member) => {
            const memberIsOwner = member.userId === room.ownerId
            const isMe = member.userId === profile.id
            const isReady = Boolean(
              session?.eveningMembers.find((entry) => entry.userId === member.userId)?.ready,
            )
            return (
              <li
                key={member.userId}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3 py-2.5',
                  memberIsOwner
                    ? 'border-amber/30 bg-amber/5'
                    : 'border-line bg-panel2/40',
                )}
              >
                <div className="relative">
                  <Avatar
                    seed={avatarSeed(member.profile)}
                    name={member.profile.name}
                    size={34}
                  />
                  {online.has(member.userId) && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-bg bg-emerald-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">
                    {isMe ? 'Ты' : member.profile.name}
                  </p>
                  <p
                    className={cn(
                      'flex items-center gap-1 text-[10px] uppercase tracking-[0.12em]',
                      memberIsOwner ? 'text-amber' : 'text-muted',
                    )}
                  >
                    {memberIsOwner && <Crown size={10} />}
                    {memberIsOwner ? 'создатель комнаты' : 'гость'}
                  </p>
                </div>
                <Chip tone={isReady ? 'amber' : 'muted'}>
                  {isReady ? 'готов' : 'не готов'}
                </Chip>
              </li>
            )
          })}
        </ul>
        {isOwner && members.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <span className="text-[11px] uppercase tracking-[0.12em] text-muted">Исключить:</span>
            {members
              .filter((member) => member.userId !== profile.id)
              .map((member) => (
                <button
                  key={member.userId}
                  type="button"
                  onClick={() => {
                    if (!confirm(`Исключить ${member.profile.name} из комнаты?`)) return
                    void run(`remove-${member.userId}`, () =>
                      backend.removeMember(room.id, member.userId),
                    )
                  }}
                  className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted transition hover:border-danger/40 hover:text-danger"
                >
                  {member.profile.name} ×
                </button>
              ))}
          </div>
        )}
      </Card>

      {!session ? (
        <Card className="mt-4">
          <h2 className="text-xl">Открытого вечера нет</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            Соберите новый состав треков — или проведите вечер по трём темам.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Button
              className="w-full"
              onClick={() => void createEvening('classic')}
              loading={busy === 'create'}
              disabled={busy === 'create'}
            >
              Создать вечер
            </Button>
            <Button
              className="w-full"
              variant="secondary"
              onClick={() => void createEvening('themed')}
              loading={busy === 'create'}
              disabled={busy === 'create'}
            >
              <Disc size={16} />
              Вечер по темам
            </Button>
            <Button
              className="w-full"
              variant="secondary"
              onClick={() => navigate(`/room/${room.id}/archive`)}
            >
              Архив
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {themed && (
            <>
              <div className="mt-4 flex items-center justify-between gap-3">
                <div>
                  <SectionLabel>Темы вечера</SectionLabel>
                  <p className="text-[12px] text-muted">
                    3 раунда · ~{estimatedMinutes(cards.length || members.length)} мин
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/rules?mode=themed')}
                  className="text-[11.5px] text-amber underline underline-offset-2"
                >
                  Правила режима
                </button>
              </div>

              {themes.map((theme) => {
                const myItem = myItems.find((item) => item.themeId === theme.id)
                const otherCards = cards.filter(
                  (card) => card.themeId === theme.id && card.ownerId !== profile.id,
                )
                const filled = otherCards.length + (myItem ? 1 : 0)

                return (
                  <Card key={theme.id} className="mt-4">
                    <div className="flex items-center justify-between gap-3">
                      <SectionLabel>
                        Раунд {theme.roundIndex} из {themes.length}
                      </SectionLabel>
                      <Chip tone="muted">
                        {filled} из {members.length}
                      </Chip>
                    </div>
                    <p className="font-serif text-[20px] leading-snug text-balance">
                      {theme.prompt}
                    </p>

                    {myItem ? (
                      <div className="mt-3 flex items-start gap-3 rounded-xl border border-line bg-panel2/50 px-3.5 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-medium">
                            {myItem.title}
                            {myItem.artist && (
                              <span className="text-muted"> · {myItem.artist}</span>
                            )}
                          </p>
                          {myItem.teaser && (
                            <p className="mt-0.5 line-clamp-2 text-[12.5px] italic text-muted">
                              «{myItem.teaser}»
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            aria-label="Изменить"
                            onClick={() => openEdit(myItem)}
                            className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-panel hover:text-ink"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            aria-label="Удалить"
                            onClick={() => {
                              if (!confirm('Удалить этот трек?')) return
                              void run(`delete-${myItem.id}`, () =>
                                backend.deleteItem(myItem.id),
                              )
                            }}
                            className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash size={15} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        className="mt-3 w-full"
                        variant="secondary"
                        onClick={() => openAdd(theme.id, theme.prompt)}
                      >
                        <Plus size={15} />
                        Добавить трек в тему
                      </Button>
                    )}

                    {otherCards.length > 0 && (
                      <div className="mt-3 border-t border-line pt-3">
                        <SectionLabel>Остальные</SectionLabel>
                        <ul className="mt-1.5 space-y-1">
                          {otherCards.map((card) => {
                            const owner = members.find(
                              (member) => member.userId === card.ownerId,
                            )
                            return (
                              <li
                                key={card.id}
                                className="text-[12.5px] leading-relaxed text-muted"
                              >
                                <span className="text-ink">
                                  {owner?.profile.name ?? 'Гость'}:
                                </span>{' '}
                                {themed
                                  ? `«${card.title || 'трек'}»`
                                  : `«${card.teaser || 'без тизера'}»`}
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    )}
                  </Card>
                )
              })}
            </>
          )}

          {!themed && (
          <Card className="mt-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <SectionLabel>Твои треки</SectionLabel>
                <p className="text-[12px] text-muted">
                  {Math.min(myCards.length, CLASSIC_TRACKS)} из {CLASSIC_TRACKS} · ~
                  {estimatedMinutes(cards.length || members.length)} мин на вечер
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => openAdd()}
                disabled={myCards.length >= CLASSIC_TRACKS}
              >
                <Plus size={15} />
                Добавить
              </Button>
            </div>

            {myItems.length === 0 ? (
              <EmptyState title="Пока ни одного трека">
                Добавьте три трека с историей. Ровно три — ни больше, ни меньше.
              </EmptyState>
            ) : myItems.length < CLASSIC_TRACKS ? (
              <p className="mb-2 rounded-xl border border-amber/25 bg-amber/5 px-3.5 py-2.5 text-[12px] text-muted">
                Нужно ещё {CLASSIC_TRACKS - myItems.length}: до трёх треков вечер не начнётся.
              </p>
            ) : null}
              {myItems.length > 0 && (
              <ul className="space-y-2.5">
                {myItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-xl border border-line bg-panel2/50 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium">
                        {item.title}
                        {item.artist && <span className="text-muted"> · {item.artist}</span>}
                      </p>
                      {item.teaser && (
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] italic text-muted">
                          «{item.teaser}»
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        aria-label="Изменить"
                        onClick={() => openEdit(item)}
                        className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-panel hover:text-ink"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label="Удалить"
                        onClick={() => {
                          if (!confirm('Удалить этот трек?')) return
                          void run(`delete-${item.id}`, () => backend.deleteItem(item.id))
                        }}
                        className="grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              )}
          </Card>
          )}

          {!themed && (
          <Card className="mt-4">
            <SectionLabel>Треки остальных</SectionLabel>
            {members
              .filter((member) => member.userId !== profile.id)
              .map((member) => {
                const memberCards = cards.filter((card) => card.ownerId === member.userId)
                return (
                  <div key={member.userId} className="border-t border-line py-3 first:border-t-0 first:pt-0">
                    <div className="flex items-center gap-2.5">
                      <Avatar seed={avatarSeed(member.profile)} name={member.profile.name} size={28} />
                      <span className="text-[13px] font-medium">{member.profile.name}</span>
                      <Chip tone="muted">{memberCards.length}</Chip>
                    </div>
                    {memberCards.length === 0 ? (
                      <p className="mt-1.5 pl-[38px] text-[12.5px] text-muted">
                        Ещё выбирает треки.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1 pl-[38px]">
                        {memberCards.map((card) => (
                          <li key={card.id} className="text-[12.5px] italic text-muted">
                            «{card.teaser || 'без тизера'}»
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
          </Card>
          )}

          <button
            type="button"
            onClick={() => navigate(`/room/${room.id}/archive`)}
            className="mt-4 flex w-full items-center justify-between rounded-2xl border border-line bg-panel/70 px-4 py-3.5 text-left transition hover:border-amber/35"
          >
            <span>
              <span className="block text-[13.5px] font-medium">Архив вечеров</span>
              <span className="block text-[11.5px] text-muted">Треки, реакции и заметки прошлых встреч</span>
            </span>
            <ChevronRight className="text-muted" />
          </button>

          <p className="mt-4 px-1 text-center text-[12px] leading-relaxed text-muted">
            {startHint}
          </p>

          <StickyBar>
            <Button
              variant={myMember?.ready ? 'secondary' : 'primary'}
              className="flex-1"
              aria-disabled={!myTracksComplete}
              onClick={() => {
                if (!myTracksComplete) {
                  setToast(
                    themed
                      ? `До готовности добавьте трек в каждую тему — ещё ${myTracksMissing}.`
                      : `До готовности добавьте ещё ${myTracksMissing} ${plural(
                          myTracksMissing,
                          'трек',
                          'трека',
                          'треков',
                        )}: нужно ровно ${CLASSIC_TRACKS}.`,
                  )
                  return
                }
                void run('ready', () => backend.setReady(session.evening.id, !myMember?.ready))
              }}
              loading={busy === 'ready'}
            >
              {myMember?.ready ? 'Я не готов' : 'Я готов'}
            </Button>
            <Button
              className="flex-1"
              onClick={start}
              disabled={!canStart}
              loading={busy === 'start'}
            >
              Начать вечер
            </Button>
          </StickyBar>
        </>
      )}

      <TrackForm
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
          setThemeId(null)
          setThemePrompt(null)
        }}
        onSubmit={submitTrack}
        initial={editing}
        themePrompt={themePrompt}
        themed={themed}
      />

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Приглашение">
        <p className="text-[13px] leading-relaxed text-muted">
          Вход возможен, пока вечер не начат. Отправьте другу ссылку или полный код — до{' '}
          {room.maxMembers} участников.
        </p>

        {telegramLink && (
          <div className="mt-4">
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.15em] text-muted">
              Ссылка для Telegram
            </p>
            <div className="break-all rounded-xl border border-line bg-bg/70 px-3.5 py-3 font-mono text-[11.5px] text-amber">
              {telegramLink}
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              onClick={() => void copyValue('telegram', telegramLink)}
            >
              {copied === 'telegram' ? <Check size={15} /> : <Copy size={15} />}
              {copied === 'telegram' ? 'Скопировано' : 'Копировать ссылку'}
            </Button>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Открывается в Telegram. Если ссылка ведёт в бота без комнаты, проверьте short name
              в BotFather.
            </p>
          </div>
        )}

        <div className="mt-4">
          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.15em] text-muted">
            Веб-ссылка
          </p>
          <div className="break-all rounded-xl border border-line bg-bg/70 px-3.5 py-3 font-mono text-[11.5px] text-amber">
            {webLink}
          </div>
          <div className="mt-2 flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => void copyValue('web', webLink)}
            >
              {copied === 'web' ? <Check size={15} /> : <Copy size={15} />}
              {copied === 'web' ? 'Скопировано' : 'Копировать'}
            </Button>
            <Button
              size="sm"
              className="flex-1"
              onClick={() =>
                shareInvite(shareLink, 'Присоединяйся к вечеру-разбору треков в «Пластинке»')
              }
            >
              <Share size={15} />
              Отправить
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.15em] text-muted">
            Код комнаты
          </p>
          <div className="break-all rounded-xl border border-line bg-bg/70 px-3.5 py-3 font-mono text-[12px] text-amber">
            {room.secret}
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="mt-2 w-full"
            onClick={() => void copyValue('code', room.secret)}
          >
            {copied === 'code' ? <Check size={15} /> : <Copy size={15} />}
            {copied === 'code' ? 'Скопировано' : 'Копировать код'}
          </Button>
        </div>

        {!telegramLink && (
          <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
            Ссылка t.me появится после настройки Mini App в BotFather. Пока используйте
            веб-ссылку или код.
          </p>
        )}
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          Код в чат бота отправлять не нужно — вставьте его в приложении на главной в поле
          «Присоединиться».
        </p>
        {backend.kind === 'demo' && (
          <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
            Демо-режим: откройте веб-ссылку во второй вкладке этого браузера — вы войдёте как
            другой участник.
          </p>
        )}
        <p className="mt-3 text-[11.5px] text-muted">
          Комната создана: {formatDate(room.createdAt)}
        </p>
      </Modal>

      <Toast open={Boolean(toast)} message={toast} onClose={() => setToast(null)} />
    </Screen>
  )
}
