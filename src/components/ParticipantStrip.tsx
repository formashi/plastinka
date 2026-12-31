import type { EveningMember, RoomMember } from '../lib/types'
import { cn } from '../lib/cn'
import { Avatar } from './Avatar'
import { avatarSeed } from '../lib/avatar'
import { Crown } from './icons'

export function ParticipantStrip({
  members,
  eveningMembers,
  online,
  meId,
  ownerId,
  showNames = false,
  compact = false,
}: {
  members: RoomMember[]
  eveningMembers: EveningMember[]
  online: Set<string>
  meId: string
  ownerId: string
  showNames?: boolean
  compact?: boolean
}) {
  const ready = new Map(eveningMembers.map((member) => [member.userId, member.ready]))

  return (
    <div className={cn('flex items-center gap-3', compact ? 'flex-wrap' : 'flex-wrap gap-x-4 gap-y-3')}>
      {members.map((member) => {
        const isOwner = member.userId === ownerId
        return (
          <div key={member.userId} className="flex items-center gap-2">
            <div className="relative">
              <Avatar
                seed={avatarSeed(member.profile)}
                name={member.profile.name}
                size={compact ? 26 : 34}
                className={cn(
                  ready.get(member.userId) && 'ring-2 ring-amber ring-offset-2 ring-offset-bg',
                )}
              />
              {isOwner && (
                <span className="absolute -left-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-amber text-amber-ink shadow-sm">
                  <Crown size={9} />
                </span>
              )}
              {online.has(member.userId) && (
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-bg bg-emerald-400" />
              )}
            </div>
            {showNames && (
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13px] font-medium">
                  {member.userId === meId ? 'Ты' : member.profile.name}
                </p>
                <p className="text-[11px] text-muted">
                  {isOwner && <span className="text-amber">создатель · </span>}
                  {ready.get(member.userId) ? 'готов' : 'не готов'}
                </p>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
