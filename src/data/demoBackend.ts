import type {
  ArchiveEntry,
  Closing,
  Evening,
  EveningMode,
  EveningTheme,
  ItemCard,
  ItemInput,
  NewEveningOptions,
  Note,
  Pick,
  Profile,
  Rating,
  Reaction,
  Room,
  RoomMember,
  RoomSummary,
  RoomView,
  SessionView,
  TrackItem,
} from '../lib/types'
import { nextPhase } from '../lib/phase'
import { telegramIdentity } from '../lib/telegram'
import { BackendError, type Backend } from './backend'

interface Db {
  profiles: Profile[]
  rooms: Room[]
  roomMembers: Array<{ roomId: string; userId: string; role: 'owner' | 'guest'; joinedAt: string }>
  evenings: Evening[]
  eveningThemes: EveningTheme[]
  eveningMembers: Array<{ eveningId: string; userId: string; ready: boolean }>
  items: TrackItem[]
  reactions: Reaction[]
  ratings: Rating[]
  notes: Note[]
  picks: Pick[]
  closings: Closing[]
}

const DB_KEY = 'track-night:db:v1'
const USER_KEY = 'track-night:demo-user'
const CHANNEL = 'track-night:changes'

const emptyDb = (): Db => ({
  profiles: [],
  rooms: [],
  roomMembers: [],
  evenings: [],
  eveningThemes: [],
  eveningMembers: [],
  items: [],
  reactions: [],
  ratings: [],
  notes: [],
  picks: [],
  closings: [],
})

function readDb(): Db {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (!raw) return emptyDb()
    const parsed = JSON.parse(raw) as Partial<Db>
    const merged = { ...emptyDb(), ...parsed }
    return {
      ...merged,
      evenings: merged.evenings.map((evening) => ({
        ...evening,
        mode: evening.mode ?? 'classic',
      })),
      items: merged.items.map((item) => ({
        ...item,
        themeId: item.themeId ?? null,
      })),
      eveningThemes: merged.eveningThemes ?? [],
      ratings: merged.ratings ?? [],
    }
  } catch {
    return emptyDb()
  }
}

const listeners = new Set<() => void>()
let channel: BroadcastChannel | null = null

function notify(): void {
  listeners.forEach((listener) => listener())
  try {
    channel?.postMessage('change')
  } catch {
    // ignore
  }
}

function writeDb(db: Db): void {
  localStorage.setItem(DB_KEY, JSON.stringify(db))
  notify()
}

function subscribeChanges(listener: () => void): () => void {
  listeners.add(listener)
  if (!channel && typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = () => listeners.forEach((item) => item())
  }
  return () => {
    listeners.delete(listener)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === DB_KEY) listeners.forEach((listener) => listener())
  })
}

let cachedProfile: Profile | null = null

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
}

function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function nowIso(): string {
  return new Date().toISOString()
}

function defaultProfile(): Profile {
  const tg = telegramIdentity()
  return {
    id: tg ? `tg_${tg.tgId}` : newId('demo'),
    name: tg?.name ?? 'Гость',
    username: tg?.username ?? null,
    photoUrl: tg?.photoUrl ?? null,
    tgId: tg?.tgId ?? null,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}

function sessionProfile(): Profile {
  if (cachedProfile) return cachedProfile
  try {
    const raw = sessionStorage.getItem(USER_KEY)
    if (raw) {
      cachedProfile = JSON.parse(raw) as Profile
      return cachedProfile
    }
  } catch {
    // ignore
  }
  cachedProfile = defaultProfile()
  try {
    sessionStorage.setItem(USER_KEY, JSON.stringify(cachedProfile))
  } catch {
    // ignore
  }
  return cachedProfile
}

function persistSessionProfile(profile: Profile): void {
  cachedProfile = profile
  try {
    sessionStorage.setItem(USER_KEY, JSON.stringify(profile))
  } catch {
    // ignore
  }
}

function randomName(id: string): string {
  const names = ['Гость', 'Слушатель', 'Меломан', 'Полуночник', 'Тихий гость']
  const index = Array.from(id).reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return names[index % names.length]
}

function profileFor(db: Db, userId: string): Profile {
  return (
    db.profiles.find((profile) => profile.id === userId) ?? {
      id: userId,
      name: randomName(userId),
      username: null,
      photoUrl: null,
      tgId: null,
      tz: null,
    }
  )
}

function membersOf(db: Db, roomId: string): RoomMember[] {
  return db.roomMembers
    .filter((member) => member.roomId === roomId)
    .map((member) => ({
      userId: member.userId,
      role: member.role,
      profile: profileFor(db, member.userId),
    }))
}

function activeEvening(db: Db, roomId: string): Evening | null {
  return (
    db.evenings
      .filter((evening) => evening.roomId === roomId && evening.status !== 'finished')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
  )
}

function createEveningRecord(
  db: Db,
  roomId: string,
  mode: EveningMode = 'classic',
  prompts: string[] = [],
): Evening {
  const evening: Evening = {
    id: newId('ev'),
    roomId,
    status: 'lobby',
    mode,
    phase: null,
    currentPosition: 0,
    createdAt: nowIso(),
    startedAt: null,
    finishedAt: null,
  }

  if (mode === 'themed') {
    const unique = new Set(prompts.map((prompt) => prompt.trim()))
    if (prompts.length !== 3 || unique.size !== 3) {
      throw new BackendError('Для тематического вечера нужно три разные темы.', 'bad_themes')
    }
    prompts.forEach((prompt, index) => {
      db.eveningThemes.push({
        id: newId('theme'),
        eveningId: evening.id,
        roundIndex: index + 1,
        prompt: prompt.trim(),
      })
    })
  }

  db.evenings.push(evening)
  return evening
}

function isMember(db: Db, roomId: string, userId: string): boolean {
  return db.roomMembers.some(
    (member) => member.roomId === roomId && member.userId === userId,
  )
}

function itemsOf(db: Db, eveningId: string): TrackItem[] {
  return db.items
    .filter((item) => item.eveningId === eveningId)
    .sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.createdAt.localeCompare(b.createdAt))
}

function revealAll(db: Db, itemId: string): void {
  const moment = nowIso()
  db.reactions
    .filter((reaction) => reaction.itemId === itemId && !reaction.revealedAt)
    .forEach((reaction) => {
      reaction.revealedAt = moment
    })
}

function revealAllRatings(db: Db, itemId: string): void {
  const moment = nowIso()
  db.ratings
    .filter((rating) => rating.itemId === itemId && !rating.revealedAt)
    .forEach((rating) => {
      rating.revealedAt = moment
    })
}

function buildSession(db: Db, evening: Evening, meId: string): SessionView {
  const items = itemsOf(db, evening.id)
  const visibleItems = items.filter(
    (item) => item.ownerId === meId || item.visibleAt !== null,
  )
  const itemIds = new Set(items.map((item) => item.id))
  const finished = evening.status === 'finished'
  const themes = db.eveningThemes
    .filter((theme) => theme.eveningId === evening.id)
    .sort((a, b) => a.roundIndex - b.roundIndex)
  const themeRounds = new Map(themes.map((theme) => [theme.id, theme.roundIndex]))

  const cards: ItemCard[] = items.map((item) => ({
    id: item.id,
    ownerId: item.ownerId,
    position: item.position,
    themeId: item.themeId,
    roundIndex: item.themeId ? (themeRounds.get(item.themeId) ?? null) : null,
    title: item.title,
    artist: item.artist,
    teaser: item.teaser,
    createdAt: item.createdAt,
    reactionCount: db.reactions.filter((reaction) => reaction.itemId === item.id).length,
    ratingCount: db.ratings.filter((rating) => rating.itemId === item.id).length,
  }))

  return {
    evening,
    members: membersOf(db, evening.roomId),
    eveningMembers: db.eveningMembers
      .filter((member) => member.eveningId === evening.id)
      .map((member) => ({ userId: member.userId, ready: member.ready })),
    themes,
    cards,
    items: visibleItems,
    reactions: db.reactions.filter(
      (reaction) =>
        itemIds.has(reaction.itemId) &&
        (reaction.userId === meId || reaction.revealedAt !== null),
    ),
    ratings: db.ratings.filter(
      (rating) =>
        itemIds.has(rating.itemId) &&
        (rating.userId === meId || rating.revealedAt !== null),
    ),
    notes: db.notes.filter(
      (note) => itemIds.has(note.itemId) && (note.userId === meId || finished),
    ),
    picks: db.picks.filter(
      (pick) => pick.eveningId === evening.id && (pick.userId === meId || finished),
    ),
    closings: db.closings.filter(
      (closing) => closing.eveningId === evening.id && (closing.userId === meId || finished),
    ),
  }
}

export function createDemoBackend(): Backend {
  return {
    kind: 'demo',

    async signIn() {
      const db = readDb()
      const me = sessionProfile()
      const existing = db.profiles.find((profile) => profile.id === me.id)
      if (existing) {
        persistSessionProfile(existing)
        return existing
      }
      db.profiles.push(me)
      writeDb(db)
      return me
    },

    async getProfile() {
      const db = readDb()
      return profileFor(db, sessionProfile().id)
    },

    async updateProfileName(name: string) {
      const clean = name.trim().slice(0, 40) || 'Гость'
      const db = readDb()
      const me = sessionProfile()
      const profile = db.profiles.find((item) => item.id === me.id)
      if (profile) profile.name = clean
      else db.profiles.push({ ...me, name: clean })
      persistSessionProfile({ ...me, name: clean })
      writeDb(db)
    },

    async createRoom(options?: NewEveningOptions) {
      const db = readDb()
      const me = sessionProfile()
      const room: Room = {
        id: newId('room'),
        secret: randomSecret(),
        ownerId: me.id,
        maxMembers: 5,
        plannedAt: null,
        createdAt: nowIso(),
      }
      if (!db.profiles.some((profile) => profile.id === me.id)) db.profiles.push(me)
      db.rooms.push(room)
      db.roomMembers.push({
        roomId: room.id,
        userId: me.id,
        role: 'owner',
        joinedAt: nowIso(),
      })
      const evening = createEveningRecord(
        db,
        room.id,
        options?.mode ?? 'classic',
        options?.themes ?? [],
      )
      db.eveningMembers.push({ eveningId: evening.id, userId: me.id, ready: false })
      writeDb(db)
      return room
    },

    async joinRoom(secret: string) {
      const db = readDb()
      const me = sessionProfile()
      const room = db.rooms.find((item) => item.secret === secret)
      if (!room) throw new BackendError('Комната не найдена. Проверьте ссылку.', 'room_not_found')

      if (!db.profiles.some((profile) => profile.id === me.id)) db.profiles.push(me)

      if (!isMember(db, room.id, me.id)) {
        const live = db.evenings.some(
          (evening) => evening.roomId === room.id && evening.status === 'live',
        )
        if (live) {
          throw new BackendError(
            'Сейчас идёт вечер — присоединиться можно до его начала.',
            'evening_live',
          )
        }
        const count = db.roomMembers.filter((member) => member.roomId === room.id).length
        if (count >= room.maxMembers) {
          throw new BackendError('В комнате уже максимум участников — пять.', 'room_full')
        }
        db.roomMembers.push({
          roomId: room.id,
          userId: me.id,
          role: 'guest',
          joinedAt: nowIso(),
        })
      }

      const lobby = db.evenings.find(
        (evening) => evening.roomId === room.id && evening.status === 'lobby',
      )
      if (lobby && !db.eveningMembers.some((member) => member.eveningId === lobby.id && member.userId === me.id)) {
        db.eveningMembers.push({ eveningId: lobby.id, userId: me.id, ready: false })
      }
      writeDb(db)
      return room
    },

    async listRooms() {
      const db = readDb()
      const me = sessionProfile()
      const rooms = db.rooms
        .filter((room) => isMember(db, room.id, me.id))
        .map<RoomSummary>((room) => {
          const evenings = db.evenings
            .filter((evening) => evening.roomId === room.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          return {
            room,
            lastEvening: evenings[0] ?? null,
            finishedCount: evenings.filter((evening) => evening.status === 'finished').length,
          }
        })
      return rooms.sort((a, b) =>
        (b.lastEvening?.createdAt ?? b.room.createdAt).localeCompare(
          a.lastEvening?.createdAt ?? a.room.createdAt,
        ),
      )
    },

    async getRoom(roomId: string) {
      const db = readDb()
      const me = sessionProfile()
      const room = db.rooms.find((item) => item.id === roomId)
      if (!room) throw new BackendError('Комната не найдена.', 'room_not_found')
      if (!isMember(db, room.id, me.id)) {
        throw new BackendError('Нет доступа к этой комнате.', 'not_member')
      }
      const evening = activeEvening(db, room.id)
      return {
        room,
        members: membersOf(db, room.id),
        session: evening ? buildSession(db, evening, me.id) : null,
      } satisfies RoomView
    },

    async createEvening(roomId: string, options?: NewEveningOptions) {
      const db = readDb()
      const me = sessionProfile()
      if (!isMember(db, roomId, me.id)) throw new BackendError('Нет доступа к комнате.', 'not_member')
      if (activeEvening(db, roomId)) {
        throw new BackendError('Сейчас уже идёт вечер или открыто лобби.', 'active_exists')
      }
      const evening = createEveningRecord(
        db,
        roomId,
        options?.mode ?? 'classic',
        options?.themes ?? [],
      )
      db.roomMembers
        .filter((member) => member.roomId === roomId)
        .forEach((member) => {
          db.eveningMembers.push({ eveningId: evening.id, userId: member.userId, ready: false })
        })
      writeDb(db)
    },

    async getArchive(roomId: string) {
      const db = readDb()
      const me = sessionProfile()
      if (!isMember(db, roomId, me.id)) throw new BackendError('Нет доступа к комнате.', 'not_member')
      return db.evenings
        .filter((evening) => evening.roomId === roomId && evening.status === 'finished')
        .sort((a, b) => (b.finishedAt ?? b.createdAt).localeCompare(a.finishedAt ?? a.createdAt))
        .map<ArchiveEntry>((evening) => ({
          evening,
          itemCount: db.items.filter((item) => item.eveningId === evening.id).length,
        }))
    },

    async getSession(eveningId: string) {
      const db = readDb()
      const me = sessionProfile()
      const evening = db.evenings.find((item) => item.id === eveningId)
      if (!evening) throw new BackendError('Вечер не найден.', 'not_found')
      if (!isMember(db, evening.roomId, me.id)) {
        throw new BackendError('Нет доступа к этой комнате.', 'not_member')
      }
      return buildSession(db, evening, me.id)
    },

    async addItem(eveningId: string, input: ItemInput, themeId?: string | null) {
      const db = readDb()
      const me = sessionProfile()
      const evening = db.evenings.find((item) => item.id === eveningId)
      if (!evening) throw new BackendError('Вечер не найден.', 'not_found')
      if (!isMember(db, evening.roomId, me.id)) throw new BackendError('Нет доступа к комнате.', 'not_member')
      if (evening.status !== 'lobby') throw new BackendError('Треки добавляются только в лобби.', 'not_lobby')

      let resolvedThemeId: string | null = null
      if (evening.mode === 'themed') {
        if (!themeId || !db.eveningThemes.some((theme) => theme.id === themeId && theme.eveningId === eveningId)) {
          throw new BackendError('Тема не найдена.', 'theme_missing')
        }
        if (db.items.some((item) => item.eveningId === eveningId && item.ownerId === me.id && item.themeId === themeId)) {
          throw new BackendError('В этой теме уже есть ваш трек.', 'items_evening_owner_theme')
        }
        resolvedThemeId = themeId
      } else if (themeId) {
        throw new BackendError('В классическом вечере нет тем.', 'bad_mode')
      }

      db.items.push({
        id: newId('item'),
        eveningId,
        ownerId: me.id,
        position: null,
        themeId: resolvedThemeId,
        title: input.title.trim(),
        artist: input.artist.trim(),
        url: input.url.trim(),
        teaser: input.teaser.trim(),
        note: input.note.trim(),
        question: input.question.trim(),
        visibleAt: null,
        createdAt: nowIso(),
      })
      writeDb(db)
    },

    async updateItem(itemId: string, input: ItemInput) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) throw new BackendError('Трек не найден.', 'not_found')
      if (item.ownerId !== me.id) throw new BackendError('Это не ваш трек.', 'not_owner')
      const evening = db.evenings.find((entry) => entry.id === item.eveningId)
      if (!evening || evening.status !== 'lobby') {
        throw new BackendError('Треки меняются только в лобби.', 'not_lobby')
      }
      item.title = input.title.trim()
      item.artist = input.artist.trim()
      item.url = input.url.trim()
      item.teaser = input.teaser.trim()
      item.note = input.note.trim()
      item.question = input.question.trim()
      writeDb(db)
    },

    async deleteItem(itemId: string) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) return
      if (item.ownerId !== me.id) throw new BackendError('Это не ваш трек.', 'not_owner')
      const evening = db.evenings.find((entry) => entry.id === item.eveningId)
      if (!evening || evening.status !== 'lobby') {
        throw new BackendError('Треки удаляются только в лобби.', 'not_lobby')
      }
      db.items = db.items.filter((entry) => entry.id !== itemId)
      db.reactions = db.reactions.filter((entry) => entry.itemId !== itemId)
      db.notes = db.notes.filter((entry) => entry.itemId !== itemId)
      writeDb(db)
    },

    async setReady(eveningId: string, ready: boolean) {
      const db = readDb()
      const me = sessionProfile()
      const member = db.eveningMembers.find(
        (entry) => entry.eveningId === eveningId && entry.userId === me.id,
      )
      if (!member) throw new BackendError('Вы не участник вечера.', 'not_member')
      member.ready = ready
      writeDb(db)
    },

    async startEvening(eveningId: string) {
      const db = readDb()
      const me = sessionProfile()
      const evening = db.evenings.find((entry) => entry.id === eveningId)
      if (!evening) throw new BackendError('Вечер не найден.', 'not_found')
      if (!isMember(db, evening.roomId, me.id)) {
        throw new BackendError('Нет доступа к комнате.', 'not_member')
      }
      if (evening.status !== 'lobby') throw new BackendError('Вечер уже начался.', 'active_exists')

      const roomMembers = db.roomMembers.filter((member) => member.roomId === evening.roomId)
      const eveningMembers = db.eveningMembers.filter((member) => member.eveningId === eveningId)
      if (eveningMembers.length !== roomMembers.length) {
        throw new BackendError('Подождите, пока все участники откроют комнату.', 'not_member')
      }
      if (!eveningMembers.every((member) => member.ready)) {
        throw new BackendError('Не все участники готовы.', 'not_ready')
      }

      const items = db.items.filter((item) => item.eveningId === eveningId)
      const themes = db.eveningThemes
        .filter((theme) => theme.eveningId === eveningId)
        .sort((a, b) => a.roundIndex - b.roundIndex)

      if (evening.mode === 'themed') {
        if (themes.length !== 3) {
          throw new BackendError('Для вечера не хватает тем.', 'theme_missing')
        }
        for (const member of roomMembers) {
          for (const theme of themes) {
            const count = items.filter(
              (item) => item.ownerId === member.userId && item.themeId === theme.id,
            ).length
            if (count !== 1) {
              throw new BackendError(
                'В каждой теме должен быть трек от каждого участника.',
                'theme_missing',
              )
            }
          }
        }
        if (items.length !== roomMembers.length * themes.length) {
          throw new BackendError('В вечере есть треки вне тем.', 'theme_missing')
        }
      } else {
        for (const member of roomMembers) {
          const count = items.filter((item) => item.ownerId === member.userId).length
          if (count !== 3) {
            throw new BackendError(
              'У каждого участника должно быть ровно три трека.',
              'no_tracks',
            )
          }
        }
      }
      if (items.length === 0) throw new BackendError('В вечере нет треков.', 'empty_evening')

      items.forEach((item) => {
        item.position = null
      })
      const orderedMembers = [...roomMembers].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
      let position = 0

      if (evening.mode === 'themed') {
        for (const theme of themes) {
          for (const member of orderedMembers) {
            const item = items.find(
              (entry) => entry.ownerId === member.userId && entry.themeId === theme.id,
            )
            if (item) {
              position += 1
              item.position = position
            }
          }
        }
      } else {
        let assigned = true
        while (assigned) {
          assigned = false
          for (const member of orderedMembers) {
            const next = items
              .filter((item) => item.ownerId === member.userId && item.position === null)
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
            if (next) {
              position += 1
              next.position = position
              assigned = true
            }
          }
        }
      }

      evening.status = 'live'
      evening.phase = 'intro'
      evening.currentPosition = 1
      evening.startedAt = nowIso()
      writeDb(db)
    },

    async advance(eveningId: string) {
      const db = readDb()
      const me = sessionProfile()
      const evening = db.evenings.find((entry) => entry.id === eveningId)
      if (!evening) throw new BackendError('Вечер не найден.', 'not_found')
      if (!isMember(db, evening.roomId, me.id)) throw new BackendError('Нет доступа к комнате.', 'not_member')
      if (evening.status !== 'live' || !evening.phase) {
        throw new BackendError('Вечер сейчас не идёт.', 'not_live')
      }

      const items = db.items.filter((item) => item.eveningId === eveningId)
      const lastPosition = items.reduce((max, item) => Math.max(max, item.position ?? 0), 0)
      const transition = nextPhase(
        evening.phase,
        evening.currentPosition,
        lastPosition,
        evening.mode,
      )
      const current = items.find((item) => item.position === evening.currentPosition)

      if (transition.finished) {
        if (current) revealAll(db, current.id)
        evening.status = 'finished'
        evening.phase = null
        evening.finishedAt = nowIso()
      } else {
        evening.phase = transition.phase
        evening.currentPosition = transition.position
        if (transition.revealItem && current) current.visibleAt = nowIso()
        if (transition.revealReactions && current) revealAll(db, current.id)
        if (transition.revealRatings && current) revealAllRatings(db, current.id)
      }
      writeDb(db)
    },

    async revealReactions(itemId: string) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) throw new BackendError('Трек не найден.', 'not_found')
      if (item.ownerId !== me.id) throw new BackendError('Реакции раскрывает ведущий трека.', 'not_owner')
      revealAll(db, itemId)
      writeDb(db)
    },

    async submitReaction(itemId: string, word: string, emoji: string) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) throw new BackendError('Трек не найден.', 'not_found')
      const evening = db.evenings.find((entry) => entry.id === item.eveningId)
      if (!evening || evening.status !== 'live' || evening.phase !== 'react') {
        throw new BackendError('Сейчас нельзя отправить реакцию.', 'not_react')
      }
      if (!isMember(db, evening.roomId, me.id)) throw new BackendError('Нет доступа к комнате.', 'not_member')
      if (db.reactions.some((reaction) => reaction.itemId === itemId && reaction.userId === me.id)) {
        throw new BackendError('Вы уже отправили реакцию.', 'already')
      }
      const clean = word.trim().slice(0, 24)
      if (!clean && !emoji) {
        throw new BackendError('Добавьте слово или смайлик.', 'empty_reaction')
      }
      db.reactions.push({
        id: newId('reaction'),
        itemId,
        userId: me.id,
        word: clean,
        emoji: emoji.slice(0, 8),
        createdAt: nowIso(),
        revealedAt: null,
      })
      const total = db.eveningMembers.filter((member) => member.eveningId === evening.id).length
      const count = db.reactions.filter((reaction) => reaction.itemId === itemId).length
      if (count >= total) revealAll(db, itemId)
      writeDb(db)
    },

    async submitRating(itemId: string, score: number) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) throw new BackendError('Трек не найден.', 'not_found')
      const evening = db.evenings.find((entry) => entry.id === item.eveningId)
      if (!evening || evening.mode !== 'themed') {
        throw new BackendError('Оценки доступны только в тематическом вечере.', 'not_themed')
      }
      if (!isMember(db, evening.roomId, me.id)) {
        throw new BackendError('Нет доступа к комнате.', 'not_member')
      }
      if (evening.status !== 'live' || evening.phase !== 'rate') {
        throw new BackendError('Оценка ставится сразу после прослушивания.', 'not_rate')
      }
      if (item.ownerId === me.id) {
        throw new BackendError('Свой трек оценивать нельзя.', 'not_item_owner')
      }
      if (!Number.isInteger(score) || score < 1 || score > 10) {
        throw new BackendError('Оценка должна быть от 1 до 10.', 'rating_range')
      }
      if (db.ratings.some((rating) => rating.itemId === itemId && rating.userId === me.id)) {
        throw new BackendError('Вы уже поставили оценку этому треку.', 'ratings_pkey')
      }
      db.ratings.push({
        itemId,
        userId: me.id,
        score,
        createdAt: nowIso(),
        revealedAt: null,
      })
      const total =
        db.eveningMembers.filter((member) => member.eveningId === evening.id).length - 1
      const count = db.ratings.filter((rating) => rating.itemId === itemId).length
      if (total <= 0 || count >= total) revealAllRatings(db, itemId)
      writeDb(db)
    },

    async revealRatings(itemId: string) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) throw new BackendError('Трек не найден.', 'not_found')
      if (item.ownerId !== me.id) {
        throw new BackendError('Оценки раскрывает ведущий трека.', 'not_item_owner')
      }
      revealAllRatings(db, itemId)
      writeDb(db)
    },

    async saveNote(itemId: string, text: string) {
      const db = readDb()
      const me = sessionProfile()
      const item = db.items.find((entry) => entry.id === itemId)
      if (!item) throw new BackendError('Трек не найден.', 'not_found')
      const existing = db.notes.find((note) => note.itemId === itemId && note.userId === me.id)
      const value = text.slice(0, 2000)
      if (existing) {
        existing.text = value
        existing.updatedAt = nowIso()
      } else {
        db.notes.push({
          id: newId('note'),
          itemId,
          userId: me.id,
          text: value,
          updatedAt: nowIso(),
        })
      }
      writeDb(db)
    },

    async saveClosing(eveningId: string, text: string) {
      const db = readDb()
      const me = sessionProfile()
      const evening = db.evenings.find((entry) => entry.id === eveningId)
      if (!evening) throw new BackendError('Вечер не найден.', 'not_found')
      if (!isMember(db, evening.roomId, me.id)) throw new BackendError('Нет доступа к комнате.', 'not_member')
      if (evening.status !== 'live' || evening.phase !== 'closing') {
        throw new BackendError('Строка на память сохраняется в финале.', 'not_closing')
      }
      const existing = db.closings.find(
        (entry) => entry.eveningId === eveningId && entry.userId === me.id,
      )
      const value = text.slice(0, 300)
      if (existing) {
        existing.text = value
        existing.createdAt = nowIso()
      } else {
        db.closings.push({
          eveningId,
          userId: me.id,
          text: value,
          createdAt: nowIso(),
        })
      }
      writeDb(db)
    },

    async pickTrack(eveningId: string, itemId: string) {
      const db = readDb()
      const me = sessionProfile()
      const evening = db.evenings.find((entry) => entry.id === eveningId)
      if (!evening) throw new BackendError('Вечер не найден.', 'not_found')
      if (evening.mode !== 'classic') {
        throw new BackendError(
          'В тематическом вечере трек вечера определяется оценками.',
          'not_classic',
        )
      }
      if (evening.phase !== 'closing') throw new BackendError('Выбор открывается в финале.', 'not_closing')
      if (!db.items.some((item) => item.id === itemId && item.eveningId === eveningId)) {
        throw new BackendError('Этот трек не из вечера.', 'bad_item')
      }
      const existing = db.picks.find((pick) => pick.eveningId === eveningId && pick.userId === me.id)
      if (existing) existing.itemId = itemId
      else db.picks.push({ eveningId, userId: me.id, itemId, createdAt: nowIso() })
      writeDb(db)
    },

    async removeMember(roomId: string, userId: string) {
      const db = readDb()
      const me = sessionProfile()
      const room = db.rooms.find((entry) => entry.id === roomId)
      if (!room) throw new BackendError('Комната не найдена.', 'room_not_found')
      if (room.ownerId !== me.id) throw new BackendError('Это может сделать только владелец комнаты.', 'not_owner')
      if (userId === room.ownerId) throw new BackendError('Владелец не может удалить себя.', 'not_owner')
      const live = db.evenings.some((evening) => evening.roomId === roomId && evening.status === 'live')
      if (live) throw new BackendError('Нельзя менять участников во время вечера.', 'room_busy')

      const lobbyIds = new Set(
        db.evenings
          .filter((evening) => evening.roomId === roomId && evening.status === 'lobby')
          .map((evening) => evening.id),
      )
      db.roomMembers = db.roomMembers.filter(
        (member) => !(member.roomId === roomId && member.userId === userId),
      )
      db.eveningMembers = db.eveningMembers.filter(
        (member) => !(lobbyIds.has(member.eveningId) && member.userId === userId),
      )
      const removedItems = db.items.filter(
        (item) => item.ownerId === userId && lobbyIds.has(item.eveningId),
      )
      const removedIds = new Set(removedItems.map((item) => item.id))
      db.items = db.items.filter((item) => !removedIds.has(item.id))
      db.reactions = db.reactions.filter((reaction) => !removedIds.has(reaction.itemId))
      db.notes = db.notes.filter((note) => !removedIds.has(note.itemId))
      writeDb(db)
    },

    subscribeRoom(_roomId: string, onChange: () => void) {
      return subscribeChanges(onChange)
    },

    subscribePresence(roomId: string, onChange: (online: string[]) => void) {
      const emit = () => {
        const db = readDb()
        onChange(db.roomMembers.filter((member) => member.roomId === roomId).map((member) => member.userId))
      }
      emit()
      return subscribeChanges(emit)
    },
  }
}
