import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../state/AppContext'
import { describeError } from '../data/backend'
import type { EveningTheme, SessionView } from '../lib/types'
import { formatDate } from '../lib/format'
import { copyText } from '../lib/telegram'
import { Button, Card, Chip, ErrorNote, SectionLabel, Spinner } from '../components/ui'
import { Screen, TopBar } from '../components/Layout'
import { Avatar } from '../components/Avatar'
import { avatarSeed } from '../lib/avatar'
import { TrackLink } from '../components/TrackLink'
import { ReactionGrid } from '../components/ReactionGrid'
import { Check, Copy } from '../components/icons'

export function EveningDetailScreen() {
  const { roomId, eveningId } = useParams<{ roomId: string; eveningId: string }>()
  const { backend, profile } = useApp()
  const navigate = useNavigate()
  const [session, setSession] = useState<SessionView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!eveningId) return
    let alive = true
    backend
      .getSession(eveningId)
      .then((next) => {
        if (alive) setSession(next)
      })
      .catch((cause) => {
        if (alive) setError(describeError(cause))
      })
    return () => {
      alive = false
    }
  }, [backend, eveningId])

  const items = useMemo(
    () =>
      session
        ? [...session.items].sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
        : [],
    [session],
  )

  const pickCounts = useMemo(() => {
    const counts = new Map<string, number>()
    session?.picks.forEach((pick) => {
      counts.set(pick.itemId, (counts.get(pick.itemId) ?? 0) + 1)
    })
    return counts
  }, [session])

  const maxPicks = Math.max(0, ...Array.from(pickCounts.values()))

  const ratingStats = new Map<string, { average: number; scores: { userId: string; score: number }[] }>()
  session?.ratings.forEach((rating) => {
    const entry = ratingStats.get(rating.itemId) ?? { average: 0, scores: [] }
    entry.scores.push({ userId: rating.userId, score: rating.score })
    ratingStats.set(rating.itemId, entry)
  })
  ratingStats.forEach((entry) => {
    entry.average =
      Math.round((entry.scores.reduce((sum, score) => sum + score.score, 0) / entry.scores.length) * 10) / 10
  })
  const bestAverage = Math.max(0, ...Array.from(ratingStats.values()).map((entry) => entry.average))

  if (error) {
    return (
      <Screen>
        <TopBar onBack={() => navigate(`/room/${roomId}/archive`)} title="Вечер" />
        <ErrorNote>{error}</ErrorNote>
      </Screen>
    )
  }

  if (!session) {
    return (
      <Screen className="flex min-h-[70dvh] items-center justify-center">
        <Spinner className="h-6 w-6 text-amber" />
      </Screen>
    )
  }

  const closings = session.closings.filter((closing) => closing.text.trim())
  const themes = [...session.themes].sort((a, b) => a.roundIndex - b.roundIndex)
  const groups =
    session.evening.mode === 'themed'
      ? themes.map((theme) => ({
          theme,
          items: items.filter((item) => item.themeId === theme.id),
        }))
      : [{ theme: null as EveningTheme | null, items }]

  async function copyTracks() {
    const text = items
      .map((item) => `${item.title} — ${item.artist}\n${item.url}`)
      .join('\n\n')
    if (await copyText(text)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <Screen>
      <TopBar
        onBack={() => navigate(`/room/${roomId}/archive`)}
        title="Вечер"
        subtitle={formatDate(session.evening.finishedAt ?? session.evening.createdAt)}
        right={<Chip tone="muted">{items.length} треков</Chip>}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {session.members.map((member) => (
          <span
            key={member.userId}
            className="flex items-center gap-2 rounded-full border border-line bg-panel/70 py-1 pl-1 pr-3 text-[12px] text-muted"
          >
            <Avatar seed={avatarSeed(member.profile)} name={member.profile.name} size={22} />
            {member.userId === profile.id ? 'Ты' : member.profile.name}
          </span>
        ))}
        <Button variant="secondary" size="sm" onClick={copyTracks}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Скопировано' : 'Скопировать треки'}
        </Button>
      </div>

      {closings.length > 0 && (
        <Card className="mb-4">
          <SectionLabel>Строки на память</SectionLabel>
          <div className="space-y-3">
            {closings.map((closing) => {
              const author = session.members.find(
                (member) => member.userId === closing.userId,
              )
              return (
                <div key={closing.userId}>
                  <p className="text-[11px] text-muted">
                    {closing.userId === profile.id
                      ? 'Ты'
                      : (author?.profile.name ?? 'Гость')}
                  </p>
                  <p className="font-serif text-[17px] leading-snug">«{closing.text}»</p>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.theme?.id ?? 'classic'}>
            {group.theme && (
              <div className="mb-3">
                <SectionLabel>
                  Раунд {group.theme.roundIndex} из {themes.length}
                </SectionLabel>
                <p className="font-serif text-[19px] leading-snug text-balance">
                  {group.theme.prompt}
                </p>
              </div>
            )}
            <div className="space-y-4">
              {group.items.map((item) => {
          const owner = session.members.find((member) => member.userId === item.ownerId)
          const reactions = session.reactions.filter((reaction) => reaction.itemId === item.id)
          const notes = session.notes.filter((note) => note.itemId === item.id && note.text.trim())
          const picks = pickCounts.get(item.id) ?? 0
          const isWinner = maxPicks > 0 && picks === maxPicks
          const stats = ratingStats.get(item.id)
          const isRatingWinner =
            session.evening.mode === 'themed' &&
            stats !== undefined &&
            stats.average > 0 &&
            stats.average === bestAverage

          return (
            <Card key={item.id} className={isWinner || isRatingWinner ? 'border-amber/40' : undefined}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-serif text-[22px] leading-tight">{item.title}</p>
                  <p className="text-[12.5px] text-muted">{item.artist}</p>
                </div>
                {isWinner && <Chip tone="amber">трек вечера</Chip>}
                {!isWinner && isRatingWinner && <Chip tone="amber">трек вечера</Chip>}
              </div>

              <div className="mt-2 flex items-center gap-2 text-[11.5px] text-muted">
                <Avatar seed={owner ? avatarSeed(owner.profile) : 'guest'} name={owner?.profile.name ?? 'Гость'} size={20} />
                вёл {owner?.userId === profile.id ? 'ты' : (owner?.profile.name ?? 'гость')}
                {picks > 0 && <span className="text-amber">· выбрали {picks}</span>}
              </div>

              {item.note && (
                <blockquote className="mt-3 border-l-2 border-amber/60 pl-3.5 text-[13px] leading-relaxed text-muted">
                  {item.note}
                </blockquote>
              )}

              {reactions.length > 0 && (
                <div className="mt-4">
                  <SectionLabel>Реакции</SectionLabel>
                  <ReactionGrid reactions={reactions} members={session.members} meId={profile.id} />
                </div>
              )}

              {stats && stats.scores.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <SectionLabel>Оценки темы</SectionLabel>
                    <span className="font-serif text-[22px] leading-none text-amber">
                      {stats.average}
                      <span className="ml-1 text-[11px] text-muted">из 10</span>
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {stats.scores.map((entry) => {
                      const author = session.members.find(
                        (member) => member.userId === entry.userId,
                      )
                      return (
                        <li
                          key={entry.userId}
                          className="flex items-center justify-between gap-3 text-[12.5px]"
                        >
                          <span className="text-muted">
                            {entry.userId === profile.id
                              ? 'Ты'
                              : (author?.profile.name ?? 'Гость')}
                          </span>
                          <span className="font-mono">{entry.score}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {notes.length > 0 && (
                <div className="mt-4">
                  <SectionLabel>Заметки</SectionLabel>
                  <div className="space-y-2">
                    {notes.map((note) => {
                      const author = session.members.find((member) => member.userId === note.userId)
                      return (
                        <div key={note.id} className="rounded-xl border border-line bg-panel2/50 px-3.5 py-2.5">
                          <p className="text-[11px] text-muted">
                            {note.userId === profile.id ? 'Ты' : (author?.profile.name ?? 'Гость')}
                          </p>
                          <p className="mt-0.5 text-[13px] leading-relaxed">{note.text}</p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="mt-4">
                <TrackLink url={item.url} />
              </div>
              </Card>
            )
          })}
            </div>
          </div>
        ))}
      </div>
    </Screen>
  )
}
