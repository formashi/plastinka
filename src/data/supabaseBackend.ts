import type { RealtimeChannel } from '@supabase/supabase-js'
import type {
  ArchiveEntry,
  Closing,
  Evening,
  EveningMember,
  EveningMode,
  EveningTheme,
  ItemCard,
  ItemInput,
  MemberRole,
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
import { supabase } from '../lib/supabase'
import { telegramIdentity, telegramInitData } from '../lib/telegram'
import { BackendError, toBackendError, type Backend } from './backend'

interface ProfileRow {
  id: string
  tg_id: number | null
  first_name: string
  username: string | null
  photo_url: string | null
  tz: string | null
}

interface RoomRow {
  id: string
  secret: string
  owner_id: string
  max_members: number
  planned_at: string | null
  created_at: string
}

interface RoomMemberRow {
  room_id: string
  user_id: string
  role: MemberRole
}

interface EveningRow {
  id: string
  room_id: string
  status: 'lobby' | 'live' | 'finished'
  mode: EveningMode
  phase: Evening['phase']
  current_position: number
  created_at: string
  started_at: string | null
  finished_at: string | null
}

interface EveningThemeRow {
  id: string
  evening_id: string
  round_index: number
  prompt: string
}

interface EveningMemberRow {
  evening_id: string
  user_id: string
  ready: boolean
}

interface ItemRow {
  id: string
  evening_id: string
  owner_id: string
  position: number | null
  theme_id: string | null
  title: string
  artist: string
  url: string
  teaser: string
  note: string
  question: string
  visible_at: string | null
  created_at: string
}

interface CardRow {
  item_id: string
  owner_id: string
  position: number | null
  theme_id: string | null
  round_index: number | null
  title: string
  artist: string
  teaser: string
  created_at: string
  reaction_count: number
  rating_count: number
}

interface ReactionRow {
  id: string
  item_id: string
  user_id: string
  word: string
  emoji: string
  created_at: string
  revealed_at: string | null
}

interface RatingRow {
  item_id: string
  user_id: string
  score: number
  created_at: string
  revealed_at: string | null
}

interface NoteRow {
  id: string
  item_id: string
  user_id: string
  text: string
  updated_at: string
}

interface PickRow {
  evening_id: string
  user_id: string
  item_id: string
  created_at: string
}

interface ClosingRow {
  evening_id: string
  user_id: string
  text: string
  created_at: string
}

function client() {
  if (!supabase) {
    throw new BackendError(
      'Supabase не настроен. Добавьте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY.',
      'no_config',
    )
  }
  return supabase
}

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    name: row.first_name,
    username: row.username,
    photoUrl: row.photo_url,
    tgId: row.tg_id,
    tz: row.tz,
  }
}

function mapRoom(row: RoomRow): Room {
  return {
    id: row.id,
    secret: row.secret,
    ownerId: row.owner_id,
    maxMembers: row.max_members,
    plannedAt: row.planned_at,
    createdAt: row.created_at,
  }
}

function mapEvening(row: EveningRow): Evening {
  return {
    id: row.id,
    roomId: row.room_id,
    status: row.status,
    mode: row.mode ?? 'classic',
    phase: row.phase,
    currentPosition: row.current_position,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  }
}

function mapEveningTheme(row: EveningThemeRow): EveningTheme {
  return {
    id: row.id,
    eveningId: row.evening_id,
    roundIndex: row.round_index,
    prompt: row.prompt,
  }
}

function mapItem(row: ItemRow): TrackItem {
  return {
    id: row.id,
    eveningId: row.evening_id,
    ownerId: row.owner_id,
    position: row.position,
    themeId: row.theme_id ?? null,
    title: row.title,
    artist: row.artist,
    url: row.url,
    teaser: row.teaser,
    note: row.note,
    question: row.question,
    visibleAt: row.visible_at,
    createdAt: row.created_at,
  }
}

function mapEveningMember(row: EveningMemberRow): EveningMember {
  return { userId: row.user_id, ready: row.ready }
}

function mapReaction(row: ReactionRow): Reaction {
  return {
    id: row.id,
    itemId: row.item_id,
    userId: row.user_id,
    word: row.word,
    emoji: row.emoji,
    createdAt: row.created_at,
    revealedAt: row.revealed_at,
  }
}

function mapRating(row: RatingRow): Rating {
  return {
    itemId: row.item_id,
    userId: row.user_id,
    score: row.score,
    createdAt: row.created_at,
    revealedAt: row.revealed_at,
  }
}

function mapNote(row: NoteRow): Note {
  return {
    id: row.id,
    itemId: row.item_id,
    userId: row.user_id,
    text: row.text,
    updatedAt: row.updated_at,
  }
}

function mapPick(row: PickRow): Pick {
  return {
    eveningId: row.evening_id,
    userId: row.user_id,
    itemId: row.item_id,
    createdAt: row.created_at,
  }
}

function mapClosing(row: ClosingRow): Closing {
  return {
    eveningId: row.evening_id,
    userId: row.user_id,
    text: row.text,
    createdAt: row.created_at,
  }
}

function mapCard(row: CardRow): ItemCard {
  return {
    id: row.item_id,
    ownerId: row.owner_id,
    position: row.position,
    themeId: row.theme_id ?? null,
    roundIndex: row.round_index ?? null,
    title: row.title ?? '',
    artist: row.artist ?? '',
    teaser: row.teaser,
    createdAt: row.created_at,
    reactionCount: row.reaction_count ?? 0,
    ratingCount: row.rating_count ?? 0,
  }
}

let authPromise: Promise<string> | null = null

async function resolveAuth(): Promise<string> {
  const sb = client()
  const { data: sessionData } = await sb.auth.getSession()
  if (!sessionData.session) {
    const { error } = await sb.auth.signInAnonymously()
    if (error) throw toBackendError(error)
  }
  const { data: userData } = await sb.auth.getUser()
  const uid = userData.user?.id
  if (!uid) throw new BackendError('Не удалось войти. Перезапустите приложение.', 'not_authenticated')
  return uid
}

async function ensureAuth(): Promise<string> {
  if (!authPromise) {
    authPromise = resolveAuth().catch((cause) => {
      authPromise = null
      throw cause
    })
  }
  return authPromise
}

async function loadMembers(roomId: string): Promise<RoomMember[]> {
  const sb = client()
  const { data: members, error } = await sb
    .from('room_members')
    .select('room_id,user_id,role')
    .eq('room_id', roomId)
  if (error) throw toBackendError(error)
  const rows = (members ?? []) as RoomMemberRow[]
  if (!rows.length) return []

  const ids = rows.map((row) => row.user_id)
  const { data: profiles, error: profileError } = await sb
    .from('profiles')
    .select('*')
    .in('id', ids)
  if (profileError) throw toBackendError(profileError)

  const byId = new Map<string, Profile>()
  ;((profiles ?? []) as ProfileRow[]).forEach((row) => byId.set(row.id, mapProfile(row)))

  return rows.map((row) => ({
    userId: row.user_id,
    role: row.role,
    profile:
      byId.get(row.user_id) ??
      ({
        id: row.user_id,
        name: 'Гость',
        username: null,
        photoUrl: null,
        tgId: null,
        tz: null,
      } satisfies Profile),
  }))
}

async function buildSession(row: EveningRow): Promise<SessionView> {
  const sb = client()
  const evening = mapEvening(row)

  const [
    members,
    eveningMembersRes,
    itemsRes,
    cardsRes,
    picksRes,
    closingsRes,
    themesRes,
  ] = await Promise.all([
    loadMembers(evening.roomId),
    sb.from('evening_members').select('*').eq('evening_id', evening.id),
    sb.from('items').select('*').eq('evening_id', evening.id),
    sb.rpc('get_cards', { p_evening: evening.id }),
    sb.from('picks').select('*').eq('evening_id', evening.id),
    sb.from('closings').select('*').eq('evening_id', evening.id),
    sb
      .from('evening_themes')
      .select('*')
      .eq('evening_id', evening.id)
      .order('round_index'),
  ])

  if (eveningMembersRes.error) throw toBackendError(eveningMembersRes.error)
  if (itemsRes.error) throw toBackendError(itemsRes.error)
  if (cardsRes.error) throw toBackendError(cardsRes.error)
  if (picksRes.error) throw toBackendError(picksRes.error)
  if (closingsRes.error) throw toBackendError(closingsRes.error)
  if (themesRes.error) throw toBackendError(themesRes.error)

  const items = ((itemsRes.data ?? []) as ItemRow[])
    .map(mapItem)
    .sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.createdAt.localeCompare(b.createdAt))

  const cards = ((cardsRes.data ?? []) as CardRow[]).map(mapCard)
  const itemIds = items.map((item) => item.id)

  let reactions: Reaction[] = []
  let ratings: Rating[] = []
  let notes: Note[] = []
  if (itemIds.length) {
    const [reactionsRes, ratingsRes, notesRes] = await Promise.all([
      sb.from('reactions').select('*').in('item_id', itemIds),
      sb.from('ratings').select('*').in('item_id', itemIds),
      sb.from('notes').select('*').in('item_id', itemIds),
    ])
    if (reactionsRes.error) throw toBackendError(reactionsRes.error)
    if (ratingsRes.error) throw toBackendError(ratingsRes.error)
    if (notesRes.error) throw toBackendError(notesRes.error)
    reactions = ((reactionsRes.data ?? []) as ReactionRow[]).map(mapReaction)
    ratings = ((ratingsRes.data ?? []) as RatingRow[]).map(mapRating)
    notes = ((notesRes.data ?? []) as NoteRow[]).map(mapNote)
  }

  return {
    evening,
    members,
    eveningMembers: ((eveningMembersRes.data ?? []) as EveningMemberRow[]).map(mapEveningMember),
    themes: ((themesRes.data ?? []) as EveningThemeRow[]).map(mapEveningTheme),
    cards,
    items,
    reactions,
    ratings,
    notes,
    picks: ((picksRes.data ?? []) as PickRow[]).map(mapPick),
    closings: ((closingsRes.data ?? []) as ClosingRow[]).map(mapClosing),
  }
}

async function fetchRoom(roomId: string): Promise<RoomRow> {
  const { data, error } = await client().from('rooms').select('*').eq('id', roomId).maybeSingle()
  if (error) throw toBackendError(error)
  if (!data) throw new BackendError('Нет доступа к этой комнате.', 'not_member')
  return data as RoomRow
}

export function createSupabaseBackend(): Backend {
  return {
    kind: 'supabase',

    async signIn() {
      const uid = await ensureAuth()
      const sb = client()
      const tg = telegramIdentity()
      const initData = telegramInitData()
      if (tg && initData) {
        try {
          await sb.functions.invoke('telegram-auth', {
            body: { initData, tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
          })
        } catch {
          // функция может быть ещё не задеплоена — не блокируем вход
        }
      }

      const { data, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle()
      if (error) throw toBackendError(error)
      if (data) return mapProfile(data as ProfileRow)

      const insert = {
        id: uid,
        first_name: tg?.name ?? 'Гость',
        tg_id: tg?.tgId ?? null,
        username: tg?.username ?? null,
        photo_url: tg?.photoUrl ?? null,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }
      const { data: created, error: insertError } = await sb
        .from('profiles')
        .insert(insert)
        .select('*')
        .single()
      if (insertError) {
        const { data: retry } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle()
        if (retry) return mapProfile(retry as ProfileRow)
        throw toBackendError(insertError)
      }
      return mapProfile(created as ProfileRow)
    },

    async getProfile() {
      const uid = await ensureAuth()
      const { data, error } = await client().from('profiles').select('*').eq('id', uid).maybeSingle()
      if (error) throw toBackendError(error)
      if (!data) throw new BackendError('Профиль не найден.', 'not_found')
      return mapProfile(data as ProfileRow)
    },

    async updateProfileName(name: string) {
      const uid = await ensureAuth()
      const clean = name.trim().slice(0, 40) || 'Гость'
      const { error } = await client().from('profiles').update({ first_name: clean }).eq('id', uid)
      if (error) throw toBackendError(error)
    },

    async createRoom(options?: NewEveningOptions) {
      const { data, error } = await client().rpc('create_room', {
        p_mode: options?.mode ?? 'classic',
        p_themes: options?.themes ?? null,
      })
      if (error) throw toBackendError(error)
      const row = (Array.isArray(data) ? data[0] : data) as { room_id: string } | null
      if (!row?.room_id) throw new BackendError('Не удалось создать комнату.', 'unknown')
      return mapRoom(await fetchRoom(row.room_id))
    },

    async joinRoom(secret: string) {
      const { data, error } = await client().rpc('join_room', { p_secret: secret })
      if (error) throw toBackendError(error)
      const roomId = (Array.isArray(data) ? data[0] : data) as string | null
      if (!roomId) throw new BackendError('Комната не найдена.', 'room_not_found')
      return mapRoom(await fetchRoom(roomId))
    },

    async listRooms() {
      const uid = await ensureAuth()
      const sb = client()
      const { data: memberships, error } = await sb
        .from('room_members')
        .select('room_id')
        .eq('user_id', uid)
      if (error) throw toBackendError(error)
      const ids = ((memberships ?? []) as Array<{ room_id: string }>).map((row) => row.room_id)
      if (!ids.length) return []

      const [roomsRes, eveningsRes] = await Promise.all([
        sb.from('rooms').select('*').in('id', ids),
        sb.from('evenings').select('*').in('room_id', ids).order('created_at', { ascending: false }),
      ])
      if (roomsRes.error) throw toBackendError(roomsRes.error)
      if (eveningsRes.error) throw toBackendError(eveningsRes.error)

      const evenings = ((eveningsRes.data ?? []) as EveningRow[]).map(mapEvening)
      const summaries = ((roomsRes.data ?? []) as RoomRow[]).map<RoomSummary>((room) => {
        const own = evenings.filter((evening) => evening.roomId === room.id)
        return {
          room: mapRoom(room),
          lastEvening: own[0] ?? null,
          finishedCount: own.filter((evening) => evening.status === 'finished').length,
        }
      })
      return summaries.sort((a, b) =>
        (b.lastEvening?.createdAt ?? b.room.createdAt).localeCompare(
          a.lastEvening?.createdAt ?? a.room.createdAt,
        ),
      )
    },

    async getRoom(roomId: string) {
      const room = await fetchRoom(roomId)
      const sb = client()
      const [members, eveningRes] = await Promise.all([
        loadMembers(room.id),
        sb
          .from('evenings')
          .select('*')
          .eq('room_id', room.id)
          .in('status', ['lobby', 'live'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ])
      if (eveningRes.error) throw toBackendError(eveningRes.error)
      const session = eveningRes.data ? await buildSession(eveningRes.data as EveningRow) : null
      return { room: mapRoom(room), members, session } satisfies RoomView
    },

    async createEvening(roomId: string, options?: NewEveningOptions) {
      const { error } = await client().rpc('create_evening', {
        p_room: roomId,
        p_mode: options?.mode ?? 'classic',
        p_themes: options?.themes ?? null,
      })
      if (error) throw toBackendError(error)
    },

    async getArchive(roomId: string) {
      const sb = client()
      const { data, error } = await sb
        .from('evenings')
        .select('*')
        .eq('room_id', roomId)
        .eq('status', 'finished')
        .order('finished_at', { ascending: false })
      if (error) throw toBackendError(error)
      const evenings = ((data ?? []) as EveningRow[]).map(mapEvening)
      if (!evenings.length) return []

      const { data: items, error: itemsError } = await sb
        .from('items')
        .select('evening_id')
        .in('evening_id', evenings.map((evening) => evening.id))
      if (itemsError) throw toBackendError(itemsError)
      const counts = new Map<string, number>()
      ;((items ?? []) as Array<{ evening_id: string }>).forEach((row) => {
        counts.set(row.evening_id, (counts.get(row.evening_id) ?? 0) + 1)
      })
      return evenings.map<ArchiveEntry>((evening) => ({
        evening,
        itemCount: counts.get(evening.id) ?? 0,
      }))
    },

    async getSession(eveningId: string) {
      const { data, error } = await client()
        .from('evenings')
        .select('*')
        .eq('id', eveningId)
        .maybeSingle()
      if (error) throw toBackendError(error)
      if (!data) throw new BackendError('Вечер не найден.', 'not_found')
      return buildSession(data as EveningRow)
    },

    async addItem(eveningId: string, input: ItemInput, themeId?: string | null) {
      const uid = await ensureAuth()
      const { error } = await client().from('items').insert({
        evening_id: eveningId,
        owner_id: uid,
        theme_id: themeId ?? null,
        title: input.title.trim(),
        artist: input.artist.trim(),
        url: input.url.trim(),
        teaser: input.teaser.trim(),
        note: input.note.trim(),
        question: input.question.trim(),
      })
      if (error) throw toBackendError(error)
    },

    async updateItem(itemId: string, input: ItemInput) {
      const { error } = await client()
        .from('items')
        .update({
          title: input.title.trim(),
          artist: input.artist.trim(),
          url: input.url.trim(),
          teaser: input.teaser.trim(),
          note: input.note.trim(),
          question: input.question.trim(),
        })
        .eq('id', itemId)
      if (error) throw toBackendError(error)
    },

    async deleteItem(itemId: string) {
      const { error } = await client().from('items').delete().eq('id', itemId)
      if (error) throw toBackendError(error)
    },

    async setReady(eveningId: string, ready: boolean) {
      const uid = await ensureAuth()
      const { error } = await client()
        .from('evening_members')
        .update({ ready })
        .eq('evening_id', eveningId)
        .eq('user_id', uid)
      if (error) throw toBackendError(error)
    },

    async startEvening(eveningId: string) {
      const { error } = await client().rpc('start_evening', { p_evening: eveningId })
      if (error) throw toBackendError(error)
    },

    async advance(eveningId: string) {
      const { error } = await client().rpc('advance', { p_evening: eveningId })
      if (error) throw toBackendError(error)
    },

    async revealReactions(itemId: string) {
      const { error } = await client().rpc('reveal_reactions', { p_item: itemId })
      if (error) throw toBackendError(error)
    },

    async submitReaction(itemId: string, word: string, emoji: string) {
      const uid = await ensureAuth()
      const clean = word.trim().slice(0, 24)
      if (!clean && !emoji) {
        throw new BackendError('Добавьте слово или смайлик.', 'empty_reaction')
      }
      const { error } = await client().from('reactions').insert({
        item_id: itemId,
        user_id: uid,
        word: clean,
        emoji: emoji.slice(0, 8),
      })
      if (error) throw toBackendError(error)
    },

    async submitRating(itemId: string, score: number) {
      const uid = await ensureAuth()
      if (!Number.isInteger(score) || score < 1 || score > 10) {
        throw new BackendError('Оценка должна быть от 1 до 10.', 'rating_range')
      }
      const { error } = await client().from('ratings').insert({
        item_id: itemId,
        user_id: uid,
        score,
      })
      if (error) throw toBackendError(error)
    },

    async revealRatings(itemId: string) {
      const { error } = await client().rpc('reveal_ratings', { p_item: itemId })
      if (error) throw toBackendError(error)
    },

    async saveNote(itemId: string, text: string) {
      const uid = await ensureAuth()
      const { error } = await client()
        .from('notes')
        .upsert(
          {
            item_id: itemId,
            user_id: uid,
            text: text.slice(0, 2000),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'item_id,user_id' },
        )
      if (error) throw toBackendError(error)
    },

    async saveClosing(eveningId: string, text: string) {
      const uid = await ensureAuth()
      const { error } = await client()
        .from('closings')
        .upsert(
          {
            evening_id: eveningId,
            user_id: uid,
            text: text.slice(0, 300),
            created_at: new Date().toISOString(),
          },
          { onConflict: 'evening_id,user_id' },
        )
      if (error) throw toBackendError(error)
    },

    async pickTrack(eveningId: string, itemId: string) {
      const uid = await ensureAuth()
      const { error } = await client()
        .from('picks')
        .upsert(
          { evening_id: eveningId, user_id: uid, item_id: itemId },
          { onConflict: 'evening_id,user_id' },
        )
      if (error) throw toBackendError(error)
    },

    async removeMember(roomId: string, userId: string) {
      const { error } = await client().rpc('remove_member', { p_room: roomId, p_user: userId })
      if (error) throw toBackendError(error)
    },

    subscribeRoom(_roomId: string, onChange: () => void) {
      const sb = client()
      const channel = sb.channel(`room-changes:${_roomId}`)
      let timer: ReturnType<typeof setTimeout> | null = null
      const trigger = () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(onChange, 120)
      }
      const tables = [
        'rooms',
        'room_members',
        'evenings',
        'evening_themes',
        'evening_members',
        'items',
        'reactions',
        'ratings',
        'notes',
        'picks',
        'profiles',
      ]
      tables.forEach((table) => {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, trigger)
      })
      channel.subscribe()
      return () => {
        if (timer) clearTimeout(timer)
        void sb.removeChannel(channel)
      }
    },

    subscribePresence(roomId: string, onChange: (online: string[]) => void) {
      const sb = client()
      let stopped = false
      let channel: RealtimeChannel | null = null

      void (async () => {
        const uid = await ensureAuth()
        if (stopped) return
        channel = sb.channel(`presence:${roomId}`, {
          config: { presence: { key: uid } },
        })
        channel.on('presence', { event: 'sync' }, () => {
          onChange(Object.keys(channel?.presenceState() ?? {}))
        })
        channel.subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void channel?.track({ online_at: new Date().toISOString() })
          }
        })
      })()

      return () => {
        stopped = true
        if (channel) void sb.removeChannel(channel)
      }
    },
  }
}
