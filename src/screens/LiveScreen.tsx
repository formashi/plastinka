import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { usePresence, useRoom } from '../hooks/useRoom'
import { describeError } from '../data/backend'
import type { Phase } from '../lib/types'
import { PHASE_LABELS } from '../lib/phase'
import { hapticImpact, hapticNotify, setClosingConfirmation } from '../lib/telegram'
import {
  Button,
  Card,
  Chip,
  ErrorNote,
  Field,
  Input,
  SectionLabel,
  Spinner,
  Textarea,
} from '../components/ui'
import { Screen, StickyBar, TopBar } from '../components/Layout'
import { AccessError } from './RoomRedirect'
import { ParticipantStrip } from '../components/ParticipantStrip'
import { ProgressRail } from '../components/ProgressRail'
import { ReactionGrid } from '../components/ReactionGrid'
import { TrackLink } from '../components/TrackLink'
import { Avatar } from '../components/Avatar'
import { avatarSeed } from '../lib/avatar'
import { Vinyl } from '../components/Vinyl'
import { NoteEditor } from '../components/NoteEditor'
import { CLASSIC_RULES, THEMED_RULES } from '../content/rules'

const EMOJI = ['🔥', '🌙', '💔', '🕯️', '✨', '🌧️', '💃', '🫥']

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export function LiveScreen() {
  const { roomId } = useParams<{ roomId: string }>()
  const { backend, profile } = useApp()
  const { view, error, reload } = useRoom(roomId)
  const online = usePresence(roomId)
  const navigate = useNavigate()

  const phase = view?.session?.evening.phase ?? null
  const position = view?.session?.evening.currentPosition ?? 0
  const currentPhase: Phase | null = phase

  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [word, setWord] = useState('')
  const [emoji, setEmoji] = useState('')
  const [scoreDraft, setScoreDraft] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [noteDirty, setNoteDirty] = useState(false)
  const [noteStatus, setNoteStatus] = useState<SaveStatus>('idle')
  const [closingText, setClosingText] = useState('')
  const [closingDirty, setClosingDirty] = useState(false)
  const [closingStatus, setClosingStatus] = useState<SaveStatus>('idle')
  const noteRef = useRef('')
  const closingRef = useRef('')
  const finishedEvening = useRef<string | null>(null)

  const liveSession = view?.session ?? null
  const isThemedSession = liveSession?.evening.mode === 'themed'
  const noteEditable =
    currentPhase === 'question' || (currentPhase === 'reveal' && isThemedSession)
  const autosaveCard = liveSession?.cards.find((card) => card.position === position)
  const autosaveItem = liveSession?.items.find((item) => item.position === position)
  const autosaveItemId = autosaveCard?.id ?? autosaveItem?.id
  const autosaveEveningId = liveSession?.evening.id ?? null

  const persistNote = useCallback(
    async (value = noteRef.current): Promise<boolean> => {
      if (!autosaveItemId || !noteEditable) return false
      setNoteStatus('saving')
      try {
        await backend.saveNote(autosaveItemId, value)
        if (noteRef.current === value) {
          setNoteDirty(false)
          setNoteStatus('saved')
        } else {
          setNoteStatus('idle')
        }
        return true
      } catch (cause) {
        setNoteStatus('error')
        setActionError(describeError(cause))
        return false
      }
    },
    [backend, autosaveItemId, noteEditable],
  )

  const persistClosing = useCallback(
    async (value = closingRef.current): Promise<boolean> => {
      if (!autosaveEveningId || currentPhase !== 'closing') return false
      setClosingStatus('saving')
      try {
        await backend.saveClosing(autosaveEveningId, value)
        if (closingRef.current === value) {
          setClosingDirty(false)
          setClosingStatus('saved')
        } else {
          setClosingStatus('idle')
        }
        return true
      } catch (cause) {
        setClosingStatus('error')
        setActionError(describeError(cause))
        return false
      }
    },
    [backend, autosaveEveningId, currentPhase],
  )

  const sessionRef = useRef(view?.session ?? null)

  useEffect(() => {
    sessionRef.current = view?.session ?? null
  }, [view])

  useEffect(() => {
    const session = sessionRef.current
    setWord('')
    setEmoji('')
    setScoreDraft(null)

    let existingNote = ''
    if (noteEditable && session) {
      const item = session.items.find((entry) => entry.position === position)
      existingNote =
        session.notes.find(
          (entry) => entry.itemId === item?.id && entry.userId === profile.id,
        )?.text ?? ''
    }
    setNote(existingNote)
    noteRef.current = existingNote
    setNoteDirty(false)
    setNoteStatus('idle')

    let existingClosing = ''
    if (currentPhase === 'closing' && session) {
      existingClosing =
        session.closings.find((entry) => entry.userId === profile.id)?.text ?? ''
    }
    setClosingText(existingClosing)
    closingRef.current = existingClosing
    setClosingDirty(false)
    setClosingStatus('idle')
  }, [currentPhase, position, profile.id, noteEditable])

  useEffect(() => {
    if (!noteEditable || !noteDirty || !autosaveItemId) return
    const value = note
    const timer = window.setTimeout(() => {
      void persistNote(value)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [note, noteDirty, noteEditable, autosaveItemId, persistNote])

  useEffect(() => {
    if (currentPhase !== 'closing' || !closingDirty || !autosaveEveningId) return
    const value = closingText
    const timer = window.setTimeout(() => {
      void persistClosing(value)
    }, 800)
    return () => window.clearTimeout(timer)
  }, [closingText, closingDirty, currentPhase, autosaveEveningId, persistClosing])

  useEffect(() => {
    const flush = () => {
      if (noteDirty) void persistNote(noteRef.current)
      if (closingDirty) void persistClosing(closingRef.current)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [noteDirty, closingDirty, persistNote, persistClosing])

  useEffect(() => {
    setClosingConfirmation(true)
    return () => setClosingConfirmation(false)
  }, [])

  if (error) return <AccessError message={error} />
  if (!view) {
    return (
      <Screen className="flex min-h-[70dvh] items-center justify-center">
        <Spinner className="h-6 w-6 text-amber" />
      </Screen>
    )
  }
  if (!view.session || view.session.evening.status !== 'live' || !currentPhase) {
    if (finishedEvening.current) {
      return <Navigate to={`/room/${roomId}/archive/${finishedEvening.current}`} replace />
    }
    return <Navigate to={`/room/${roomId}/lobby`} replace />
  }

  const { room, members, session } = view
  const evening = session.evening
  const cards = [...session.cards].sort(
    (a, b) => (a.position ?? 999) - (b.position ?? 999),
  )
  const currentCard = cards.find((card) => card.position === position)
  const currentItem = session.items.find((item) => item.position === position)
  const currentId = currentCard?.id ?? currentItem?.id
  const themes = session.themes
  const themed = session.evening.mode === 'themed'
  const currentTheme =
    themes.find((theme) => theme.id === (currentItem?.themeId ?? currentCard?.themeId)) ?? null
  const guideId = currentCard?.ownerId
  const guide = members.find((member) => member.userId === guideId)
  const isGuide = guideId === profile.id
  const roomOwner = members.find((member) => member.userId === room.ownerId)
  const isRoomOwner = room.ownerId === profile.id
  const ownReaction = currentId
    ? session.reactions.find(
        (reaction) => reaction.itemId === currentId && reaction.userId === profile.id,
      )
    : undefined
  const submitted = currentCard?.reactionCount ?? 0
  const total = members.length
  const allSubmitted = total > 0 && submitted >= total
  const revealAvailable = allSubmitted || isGuide
  const itemReactions = currentId
    ? session.reactions.filter((reaction) => reaction.itemId === currentId)
    : []
  const itemRatings = currentId
    ? session.ratings.filter((rating) => rating.itemId === currentId)
    : []
  const myRating = itemRatings.find((rating) => rating.userId === profile.id)
  const ratingGoal = isThemedSession ? Math.max(members.length - 1, 0) : 0
  const ratingsSubmitted = currentCard?.ratingCount ?? 0
  const allRated = ratingGoal > 0 && ratingsSubmitted >= ratingGoal
  const averageRating =
    itemRatings.length > 0
      ? Math.round((itemRatings.reduce((sum, rating) => sum + rating.score, 0) / itemRatings.length) * 10) / 10
      : null
  const myPick = session.picks.find((pick) => pick.userId === profile.id)?.itemId

  async function advance() {
    if (busy) return
    setBusy('advance')
    setActionError(null)
    hapticImpact('medium')
    const finishing = evening.phase === 'closing'
    if (finishing) finishedEvening.current = evening.id
    try {
      if (noteEditable && noteDirty) {
        const saved = await persistNote(note)
        if (!saved) return
      }
      if (currentPhase === 'closing' && closingDirty) {
        const saved = await persistClosing(closingText)
        if (!saved) return
      }
      await backend.advance(evening.id)
      if (finishing) {
        hapticNotify('success')
        setClosingConfirmation(false)
        navigate(`/room/${room.id}/archive/${evening.id}`, { replace: true })
        return
      }
      await reload(true)
    } catch (cause) {
      setActionError(describeError(cause))
    } finally {
      setBusy(null)
    }
  }

  async function sendReaction() {
    if (!currentId || busy) return
    if (!word.trim() && !emoji) {
      setActionError('Добавьте слово или смайлик.')
      return
    }
    setBusy('reaction')
    setActionError(null)
    try {
      await backend.submitReaction(currentId, word, emoji)
      hapticNotify('success')
      await reload(true)
    } catch (cause) {
      hapticNotify('error')
      setActionError(describeError(cause))
    } finally {
      setBusy(null)
    }
  }

  async function sendRating() {
    if (!currentId || scoreDraft === null || busy) return
    setBusy('rating')
    setActionError(null)
    try {
      await backend.submitRating(currentId, scoreDraft)
      hapticNotify('success')
      setScoreDraft(null)
      await reload(true)
    } catch (cause) {
      hapticNotify('error')
      setActionError(describeError(cause))
    } finally {
      setBusy(null)
    }
  }

  async function pick(itemId: string) {
    setBusy(`pick-${itemId}`)
    setActionError(null)
    try {
      await backend.pickTrack(evening.id, itemId)
      await reload(true)
    } catch (cause) {
      setActionError(describeError(cause))
    } finally {
      setBusy(null)
    }
  }

  async function leave() {
    if (!confirm('Выйти из вечера? Он продолжится без вас.')) return
    if (noteEditable && noteDirty) {
      const saved = await persistNote(note)
      if (!saved) return
    }
    if (currentPhase === 'closing' && closingDirty) {
      const saved = await persistClosing(closingText)
      if (!saved) return
    }
    navigate(`/room/${room.id}/lobby`)
  }

  const ratingsRevealable = isThemedSession && (allRated || isGuide)

  const body = (() => {
    switch (currentPhase) {
      case 'intro':
        return (
          <div className="space-y-5">
            <div>
              <SectionLabel>Правила</SectionLabel>
              <ol className="space-y-2.5">
                {(themed ? THEMED_RULES.introLive : CLASSIC_RULES.introLive).map((rule, index) => (
                  <li key={rule} className="flex gap-3 text-[13.5px]">
                    <span className="font-mono text-[11px] text-amber">{String(index + 1).padStart(2, '0')}</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ol>
            </div>
            {themed && themes.length > 0 && (
              <div className="border-t border-line pt-4">
                <SectionLabel>Темы вечера</SectionLabel>
                <p className="mt-1 text-[12px] text-muted">
                  {themes.length} раунда · сейчас тема 1
                </p>
                <ol className="mt-2 space-y-2">
                  {themes.map((theme) => (
                    <li key={theme.id} className="flex gap-3 text-[13px] leading-relaxed">
                      <span className="font-mono text-[11px] text-amber">
                        {theme.roundIndex}
                      </span>
                      <span>{theme.prompt}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <div className="border-t border-line pt-4">
              <SectionLabel>Состав</SectionLabel>
              <ParticipantStrip
                members={members}
                eveningMembers={session.eveningMembers}
                online={online}
                meId={profile.id}
                ownerId={room.ownerId}
                showNames
              />
            </div>
            <p className="text-[13px] text-muted">
              {cards.length} {cards.length === 1 ? 'трек' : 'треков'} · примерно{' '}
              {cards.length * 7} минут. Музыка — у каждого в своём сервисе, связь — в удобном приложении.
            </p>
            <Button className="w-full" onClick={advance} loading={busy === 'advance'}>
              Начинаем
            </Button>
          </div>
        )

      case 'context':
        return (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar seed={guide ? avatarSeed(guide.profile) : 'guest'} name={guide?.profile.name ?? 'Гость'} size={36} />
              <div>
                <p className="text-[13.5px] font-medium">{guide?.profile.name ?? 'Ведущий'}</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-muted">ведёт трек</p>
              </div>
            </div>
            <blockquote className="border-l-2 border-amber pl-4 font-serif text-[21px] leading-snug text-balance">
              {themed
                ? currentTheme?.prompt ?? 'Тема раунда'
                : `«${currentCard?.teaser || 'Без тизера — пусть будет сюрприз'}»`}
            </blockquote>
            <p className="text-[13.5px] leading-relaxed text-muted">
              {themed
                ? `${isGuide ? 'Ты' : (guide?.profile.name ?? 'Ведущий')} принёс трек под тему. Все видят название — включаем и слушаем.`
                : `Пусть ${isGuide ? 'ты' : (guide?.profile.name ?? 'ведущий')} скажет пару слов о треке — не называя его. Остальные просто слушают.`}
            </p>
            {themed && currentItem && (
              <p className="rounded-xl border border-line bg-panel2/60 px-3.5 py-2.5 text-[12.5px]">
                <span className="text-muted">Трек: </span>
                <span className="text-ink">{currentItem.title}</span>
                {currentItem.artist && <span className="text-muted"> · {currentItem.artist}</span>}
              </p>
            )}
            {!themed && isGuide && currentItem && (
              <p className="rounded-xl border border-line bg-panel2/60 px-3.5 py-2.5 text-[12.5px] text-muted">
                Ты ведёшь: <span className="text-ink">{currentItem.title}</span> · {currentItem.artist}
              </p>
            )}
            <Button className="w-full" onClick={advance} loading={busy === 'advance'}>
              К прослушиванию
            </Button>
          </div>
        )

      case 'listen':
        return (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar seed={guide ? avatarSeed(guide.profile) : 'guest'} name={guide?.profile.name ?? 'Гость'} size={36} />
              <div>
                <p className="text-[13.5px] font-medium">{guide?.profile.name ?? 'Ведущий'}</p>
                <p className="text-[11px] uppercase tracking-[0.14em] text-muted">ведёт трек</p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-4 py-2">
              <Vinyl size={150} spinning />
              {currentItem ? (
                <div className="text-center">
                  <p className="font-serif text-[22px] leading-tight">{currentItem.title}</p>
                  <p className="text-[12.5px] text-muted">{currentItem.artist}</p>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <Spinner /> Открываем трек…
                  <button type="button" className="text-amber" onClick={() => void reload(true)}>
                    обновить
                  </button>
                </div>
              )}
            </div>

            {currentItem && <TrackLink url={currentItem.url} className="w-full" />}

            {isRoomOwner ? (
              <Button
                className="w-full"
                onClick={advance}
                loading={busy === 'advance'}
                disabled={Boolean(busy)}
              >
                Закончить прослушивание
              </Button>
            ) : (
              <div className="rounded-2xl border border-line bg-panel2/50 px-4 py-4 text-center">
                <p className="font-serif text-[17px]">Слушаем вместе</p>
                <p className="mt-1 text-[12.5px] text-muted">
                  Ждём, пока {roomOwner?.profile.name ?? 'создатель комнаты'} закончит прослушивание.
                </p>
              </div>
            )}
            <p className="text-center text-[11.5px] leading-relaxed text-muted">
              Каждый слушает у себя. Идеальной синхронности не будет — это нормально.
            </p>
          </div>
        )

      case 'react':
        return (
          <div className="space-y-5">
            <div>
              <SectionLabel>Одно слово</SectionLabel>
              <p className="text-[13.5px] leading-relaxed text-muted">
                Что осталось после трека? Одно слово или короткая фраза. Остальные увидят ответы
                одновременно.
              </p>
            </div>

            {ownReaction ? (
              <div className="rounded-2xl border border-amber/30 bg-amber/8 px-4 py-4 text-center">
                <p className="text-[11px] uppercase tracking-[0.16em] text-amber">твой ответ</p>
                <p className="mt-1 font-serif text-3xl">
                  {ownReaction.emoji}
                  {ownReaction.word ? ` ${ownReaction.word}` : ''}
                </p>
                <p className="mt-2 text-[12px] text-muted">
                  Ответили {submitted} из {total}. Ждём остальных…
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <Input
                  value={word}
                  onChange={(event) => setWord(event.target.value)}
                  placeholder="Например, «тепло»"
                  maxLength={24}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void sendReaction()
                  }}
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {EMOJI.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setEmoji(emoji === value ? '' : value)}
                      className={`grid h-9 w-9 place-items-center rounded-full border text-[17px] transition ${
                        emoji === value
                          ? 'border-amber bg-amber/15'
                          : 'border-line bg-panel2/60 hover:border-amber/40'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <p className="text-center text-[11.5px] leading-relaxed text-muted">
                  Можно без слов — выберите смайлик и отправьте.
                </p>
                <Button
                  className="w-full"
                  onClick={sendReaction}
                  loading={busy === 'reaction'}
                  disabled={(!word.trim() && !emoji) || Boolean(busy)}
                >
                  Отправить реакцию
                </Button>
                <p className="text-center text-[11.5px] text-muted">
                  Ответили {submitted} из {total}
                </p>
              </div>
            )}

            <Button
              variant={allSubmitted ? 'primary' : 'secondary'}
              className="w-full"
              onClick={advance}
              disabled={!revealAvailable || Boolean(busy)}
              loading={busy === 'advance'}
            >
              {themed
                ? allSubmitted
                  ? 'К оценке'
                  : isGuide
                    ? 'Раскрыть досрочно'
                    : 'Ждём остальных'
                : allSubmitted
                  ? 'Показать реакции'
                  : isGuide
                    ? 'Раскрыть досрочно'
                    : 'Ждём остальных'}
            </Button>
          </div>
        )

      case 'rate':
        return (
          <div className="space-y-5">
            <div>
              <SectionLabel>Насколько трек отвечает теме?</SectionLabel>
              <p className="font-serif text-[19px] leading-snug text-balance">
                {currentTheme?.prompt ?? 'Тема раунда'}
              </p>
              {currentItem ? (
                <p className="mt-2 text-[13.5px]">
                  <span className="text-ink">{currentItem.title}</span>
                  {currentItem.artist && (
                    <span className="text-muted"> · {currentItem.artist}</span>
                  )}
                </p>
              ) : (
                <p className="mt-2 text-[12px] text-muted">Трек {position} из {cards.length}</p>
              )}
            </div>

            {isGuide ? (
              <div className="rounded-2xl border border-line bg-panel2/50 px-4 py-4 text-center">
                <p className="font-serif text-[18px]">Это ваш трек</p>
                <p className="mt-1 text-[12.5px] text-muted">
                  Свой трек не оценивают. Оценили {ratingsSubmitted} из {ratingGoal}.
                </p>
              </div>
            ) : myRating ? (
              <div className="rounded-2xl border border-amber/30 bg-amber/8 px-4 py-4 text-center">
                <p className="text-[11px] uppercase tracking-[0.16em] text-amber">твоя оценка</p>
                <p className="mt-1 font-serif text-4xl">{myRating.score}</p>
                <p className="mt-2 text-[12px] text-muted">
                  Оценили {ratingsSubmitted} из {ratingGoal}. Ждём остальных…
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setScoreDraft(value)}
                      className={`h-11 rounded-xl border text-[15px] font-medium transition ${
                        scoreDraft === value
                          ? 'border-amber bg-amber text-amber-ink'
                          : 'border-line bg-panel2/60 hover:border-amber/40'
                      }`}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between px-1 text-[10.5px] uppercase tracking-[0.1em] text-muted">
                  <span>не в тему</span>
                  <span>прямо в тему</span>
                </div>
                <Button
                  className="w-full"
                  onClick={sendRating}
                  loading={busy === 'rating'}
                  disabled={scoreDraft === null || Boolean(busy)}
                >
                  Отправить оценку
                </Button>
                <p className="text-center text-[11.5px] text-muted">
                  Оценили {ratingsSubmitted} из {ratingGoal}
                </p>
              </div>
            )}

            <Button
              variant={allRated ? 'primary' : 'secondary'}
              className="w-full"
              onClick={advance}
              disabled={!ratingsRevealable || Boolean(busy)}
              loading={busy === 'advance'}
            >
              {allRated
                ? 'Показать оценки'
                : isGuide
                  ? 'Раскрыть досрочно'
                  : 'Ждём остальных'}
            </Button>
          </div>
        )

      case 'reveal':
        return (
          <div className="space-y-5">
            <div>
              <SectionLabel>Реакции</SectionLabel>
              <ReactionGrid reactions={itemReactions} members={members} meId={profile.id} />
            </div>

            {themed && (
              <div className="border-t border-line pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <SectionLabel>Оценки темы</SectionLabel>
                  {averageRating !== null && (
                    <span className="font-serif text-[26px] leading-none text-amber">
                      {averageRating}
                      <span className="ml-1 text-[12px] text-muted">из 10</span>
                    </span>
                  )}
                </div>
                {itemRatings.length === 0 ? (
                  <p className="text-[12.5px] text-muted">Этот трек никто не оценивал.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {itemRatings.map((rating) => {
                      const author = members.find((member) => member.userId === rating.userId)
                      return (
                        <li
                          key={rating.userId}
                          className="flex items-center justify-between gap-3 text-[13px]"
                        >
                          <span className="text-muted">
                            {rating.userId === profile.id
                              ? 'Ты'
                              : (author?.profile.name ?? 'Гость')}
                          </span>
                          <span className="font-mono text-ink">{rating.score}</span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}

            <div className="border-t border-line pt-4">
              {currentItem ? (
                <>
                  <p className="font-serif text-[24px] leading-tight">{currentItem.title}</p>
                  <p className="text-[13px] text-muted">{currentItem.artist}</p>
                  {currentItem.note && (
                    <blockquote className="mt-3 rounded-xl border-l-2 border-amber bg-panel2/50 py-2.5 pl-4 pr-3 text-[13.5px] leading-relaxed">
                      {currentItem.note}
                    </blockquote>
                  )}
                  {themed && (
                    <div className="mt-4">
                      <NoteEditor
                        value={note}
                        status={noteStatus}
                        disabled={busy === 'advance'}
                        onChange={(value) => {
                          setNote(value)
                          noteRef.current = value
                          setNoteDirty(true)
                          setNoteStatus('idle')
                        }}
                        onBlur={() => {
                          if (noteDirty) void persistNote(note)
                        }}
                        onRetry={() => void persistNote(note)}
                      />
                    </div>
                  )}
                  <div className="mt-3">
                    <TrackLink url={currentItem.url} />
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">Трек ещё загружается…</p>
              )}
            </div>
            <Button
              className="w-full"
              onClick={advance}
              disabled={Boolean(busy)}
              loading={busy === 'advance'}
            >
              Дальше
            </Button>
          </div>
        )

      case 'question':
        return (
          <div className="space-y-5">
            <div>
              <SectionLabel>Вопрос от {guide?.profile.name ?? 'ведущего'}</SectionLabel>
              <p className="font-serif text-[22px] leading-snug text-balance">
                {currentItem?.question || 'Что тебе запомнилось в этом треке?'}
              </p>
            </div>
            <NoteEditor
              value={note}
              status={noteStatus}
              disabled={busy === 'advance'}
              onChange={(value) => {
                setNote(value)
                noteRef.current = value
                setNoteDirty(true)
                setNoteStatus('idle')
              }}
              onBlur={() => {
                if (noteDirty) void persistNote(note)
              }}
              onRetry={() => void persistNote(note)}
            />
            <Button
              className="w-full"
              onClick={advance}
              disabled={Boolean(busy)}
              loading={busy === 'advance'}
            >
              Дальше
            </Button>
          </div>
        )

      case 'closing': {
        const themedScores = [...session.items]
          .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
          .map((item) => {
            const scores = session.ratings
              .filter((rating) => rating.itemId === item.id)
              .map((rating) => rating.score)
            const average =
              scores.length > 0
                ? Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10
                : null
            const theme = session.themes.find((entry) => entry.id === item.themeId)
            return { item, average, theme }
          })
        const bestScore = Math.max(
          0,
          ...themedScores.map((entry) => entry.average ?? 0),
        )

        return (
          <div className="space-y-5">
            <div>
              <SectionLabel>Финал</SectionLabel>
              <p className="text-[13.5px] leading-relaxed text-muted">
                {themed
                  ? 'Трек вечера — по средней оценке соответствия теме. После завершения всё соберётся в архиве.'
                  : 'Выберите трек вечера. После завершения всё соберётся в архиве.'}
              </p>
            </div>
            {themed ? (
              <ul className="space-y-2">
                {themedScores.map(({ item, average, theme }) => {
                  const owner = members.find((member) => member.userId === item.ownerId)
                  const leading = average !== null && average === bestScore
                  return (
                    <li
                      key={item.id}
                      className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 ${
                        leading ? 'border-amber bg-amber/10' : 'border-line bg-panel2/50'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium">{item.title}</span>
                        <span className="block text-[11.5px] text-muted">
                          {owner?.profile.name ?? 'Гость'}
                          {theme ? ` · раунд ${theme.roundIndex}` : ''}
                        </span>
                      </span>
                      <span className="shrink-0 font-serif text-[18px] text-amber">
                        {average ?? '—'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <ul className="space-y-2">
                {[...session.items]
                  .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
                  .map((item) => {
                    const owner = members.find((member) => member.userId === item.ownerId)
                    const selected = myPick === item.id
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => pick(item.id)}
                          disabled={busy === `pick-${item.id}`}
                          className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                            selected
                              ? 'border-amber bg-amber/10'
                              : 'border-line bg-panel2/50 hover:border-amber/40'
                          }`}
                        >
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                              selected ? 'border-amber bg-amber text-amber-ink' : 'border-line'
                            }`}
                          >
                            {selected && <span className="text-[10px]">✓</span>}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-medium">{item.title}</span>
                            <span className="block text-[11.5px] text-muted">
                              {item.artist} · {owner?.profile.name ?? 'Гость'}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            )}
            <Field
              label="Одна строка на память"
              hint="Её увидят все в архиве после вечера. Необязательно."
            >
              <Textarea
                value={closingText}
                onChange={(event) => {
                  const value = event.target.value
                  setClosingText(value)
                  closingRef.current = value
                  setClosingDirty(true)
                  setClosingStatus('idle')
                }}
                onBlur={() => {
                  if (closingDirty) void persistClosing(closingText)
                }}
                disabled={busy === 'advance'}
                placeholder="Что осталось после этого вечера?"
                maxLength={300}
              />
              <div className="mt-1.5 min-h-[16px] text-[11.5px] leading-snug text-muted">
                {closingStatus === 'saving' && 'Сохраняем…'}
                {closingStatus === 'saved' && 'Сохранено'}
                {closingStatus === 'error' && (
                  <span className="text-danger">
                    Не удалось сохранить.{' '}
                    <button
                      type="button"
                      className="underline underline-offset-2"
                      onClick={() => void persistClosing(closingText)}
                    >
                      Повторить
                    </button>
                  </span>
                )}
              </div>
            </Field>
            <Button
              className="w-full"
              onClick={advance}
              disabled={Boolean(busy)}
              loading={busy === 'advance'}
            >
              Завершить вечер
            </Button>
          </div>
        )
      }

      default:
        return null
    }
  })()

  return (
    <Screen>
      <TopBar
        onBack={() => void leave()}
        title="Вечер идёт"
        subtitle={PHASE_LABELS[currentPhase]}
        right={<Chip tone="amber">{position}/{cards.length}</Chip>}
      />

      <div className="mb-4">
        <ProgressRail cards={cards} current={position} />
      </div>

      <div className="mb-3 flex items-center justify-between">
        <ParticipantStrip
          members={members}
          eveningMembers={session.eveningMembers}
          online={online}
          meId={profile.id}
          ownerId={room.ownerId}
          compact
        />
        <span className="text-[11px] uppercase tracking-[0.14em] text-muted">
          {guide?.profile.name ?? ''}
        </span>
      </div>

      {actionError && <div className="mb-3"><ErrorNote>{actionError}</ErrorNote></div>}

      <Card key={`${currentPhase}-${position}`} className="rise">
        {currentTheme && currentPhase !== 'intro' && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Chip tone="amber">
              Раунд {currentTheme.roundIndex} из {themes.length}
            </Chip>
            <span className="text-[12px] leading-snug text-muted">{currentTheme.prompt}</span>
          </div>
        )}
        {body}
      </Card>

      <StickyBar>
        <div className="flex w-full items-center justify-between gap-3">
          <p className="text-[11.5px] leading-tight text-muted">
            {currentPhase === 'react'
              ? `Реакции · ${submitted}/${total}`
              : currentPhase === 'listen'
                ? 'Слушаем вместе'
                : 'Связь — в удобном приложении'}
          </p>
          <Chip tone="muted">трек {position} из {cards.length}</Chip>
        </div>
      </StickyBar>
    </Screen>
  )
}
