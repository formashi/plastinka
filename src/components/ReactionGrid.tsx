import type { Reaction, RoomMember } from '../lib/types'
import { Avatar } from './Avatar'
import { avatarSeed } from '../lib/avatar'

export function ReactionGrid({
  reactions,
  members,
  meId,
}: {
  reactions: Reaction[]
  members: RoomMember[]
  meId: string
}) {
  if (!reactions.length) {
    return <p className="text-sm text-muted">Реакций пока нет.</p>
  }

  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {reactions.map((reaction) => {
        const member = members.find((item) => item.userId === reaction.userId)
        return (
          <div
            key={reaction.id}
            className="flex items-center gap-3 rounded-xl border border-line bg-panel2/60 px-3.5 py-3"
          >
            <Avatar
              seed={member ? avatarSeed(member.profile) : reaction.userId}
              name={member?.profile.name ?? 'Гость'}
              size={32}
            />
            <div className="min-w-0">
              <p className="text-[11px] text-muted">
                {reaction.userId === meId ? 'Ты' : (member?.profile.name ?? 'Гость')}
              </p>
              <p className="truncate font-serif text-lg leading-tight">
                {(reaction.emoji + (reaction.word ? ` ${reaction.word}` : '')).trim() || '—'}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
