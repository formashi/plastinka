export type Phase =
  | 'intro'
  | 'context'
  | 'listen'
  | 'react'
  | 'rate'
  | 'reveal'
  | 'question'
  | 'closing'

export type EveningStatus = 'lobby' | 'live' | 'finished'

export type EveningMode = 'classic' | 'themed'

export type MemberRole = 'owner' | 'guest'

export interface Profile {
  id: string
  name: string
  username: string | null
  photoUrl: string | null
  tgId: number | null
  tz: string | null
}

export interface Room {
  id: string
  secret: string
  ownerId: string
  maxMembers: number
  plannedAt: string | null
  createdAt: string
}

export interface RoomMember {
  userId: string
  role: MemberRole
  profile: Profile
}

export interface Evening {
  id: string
  roomId: string
  status: EveningStatus
  mode: EveningMode
  phase: Phase | null
  currentPosition: number
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

export interface EveningTheme {
  id: string
  eveningId: string
  roundIndex: number
  prompt: string
}

export interface EveningMember {
  userId: string
  ready: boolean
}

export interface TrackItem {
  id: string
  eveningId: string
  ownerId: string
  position: number | null
  themeId: string | null
  title: string
  artist: string
  url: string
  teaser: string
  note: string
  question: string
  visibleAt: string | null
  createdAt: string
}

export interface ItemCard {
  id: string
  ownerId: string
  position: number | null
  themeId: string | null
  roundIndex: number | null
  title: string
  artist: string
  teaser: string
  createdAt: string
  reactionCount: number
  ratingCount: number
}

export interface Reaction {
  id: string
  itemId: string
  userId: string
  word: string
  emoji: string
  createdAt: string
  revealedAt: string | null
}

export interface Rating {
  itemId: string
  userId: string
  score: number
  createdAt: string
  revealedAt: string | null
}

export interface Note {
  id: string
  itemId: string
  userId: string
  text: string
  updatedAt: string
}

export interface Pick {
  eveningId: string
  userId: string
  itemId: string
  createdAt: string
}

export interface Closing {
  eveningId: string
  userId: string
  text: string
  createdAt: string
}

export interface SessionView {
  evening: Evening
  members: RoomMember[]
  eveningMembers: EveningMember[]
  themes: EveningTheme[]
  cards: ItemCard[]
  items: TrackItem[]
  reactions: Reaction[]
  ratings: Rating[]
  notes: Note[]
  picks: Pick[]
  closings: Closing[]
}

export interface RoomView {
  room: Room
  members: RoomMember[]
  session: SessionView | null
}

export interface RoomSummary {
  room: Room
  lastEvening: Evening | null
  finishedCount: number
}

export interface ArchiveEntry {
  evening: Evening
  itemCount: number
}

export interface ItemInput {
  title: string
  artist: string
  url: string
  teaser: string
  note: string
  question: string
}

export interface NewEveningOptions {
  mode: EveningMode
  themes?: string[]
}
