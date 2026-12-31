import type {
  ArchiveEntry,
  ItemInput,
  NewEveningOptions,
  Profile,
  Room,
  RoomSummary,
  RoomView,
  SessionView,
} from '../lib/types'

export type BackendKind = 'demo' | 'supabase'

export class BackendError extends Error {
  code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'BackendError'
    this.code = code
  }
}

export interface Backend {
  kind: BackendKind

  signIn(): Promise<Profile>
  getProfile(): Promise<Profile>
  updateProfileName(name: string): Promise<void>

  createRoom(options?: NewEveningOptions): Promise<Room>
  joinRoom(secret: string): Promise<Room>
  listRooms(): Promise<RoomSummary[]>
  getRoom(roomId: string): Promise<RoomView>
  createEvening(roomId: string, options?: NewEveningOptions): Promise<void>
  getArchive(roomId: string): Promise<ArchiveEntry[]>
  getSession(eveningId: string): Promise<SessionView>

  addItem(eveningId: string, input: ItemInput, themeId?: string | null): Promise<void>
  updateItem(itemId: string, input: ItemInput): Promise<void>
  deleteItem(itemId: string): Promise<void>
  setReady(eveningId: string, ready: boolean): Promise<void>
  startEvening(eveningId: string): Promise<void>
  advance(eveningId: string): Promise<void>
  revealReactions(itemId: string): Promise<void>
  submitReaction(itemId: string, word: string, emoji: string): Promise<void>
  submitRating(itemId: string, score: number): Promise<void>
  revealRatings(itemId: string): Promise<void>
  saveNote(itemId: string, text: string): Promise<void>
  saveClosing(eveningId: string, text: string): Promise<void>
  pickTrack(eveningId: string, itemId: string): Promise<void>
  removeMember(roomId: string, userId: string): Promise<void>

  subscribeRoom(roomId: string, onChange: () => void): () => void
  subscribePresence(roomId: string, onChange: (online: string[]) => void): () => void
}

const MESSAGES: Record<string, string> = {
  room_full: 'В комнате уже максимум участников — пять.',
  room_not_found: 'Комната не найдена. Проверьте ссылку-приглашение.',
  not_authenticated: 'Не удалось войти. Перезапустите приложение.',
  active_exists: 'Сейчас уже идёт вечер или открыто лобби.',
  not_member: 'Нет доступа к этой комнате.',
  room_busy: 'Нельзя изменить участников во время вечера.',
  evening_live: 'Сейчас идёт вечер — присоединиться можно до его начала.',
  not_owner: 'Это может сделать только владелец комнаты.',
  not_item_owner: 'Это может сделать только ведущий трека.',
  not_classic: 'В тематическом вечере трек вечера определяется оценками.',
  ratings_pkey: 'Вы уже поставили оценку этому треку.',
  rating_range: 'Оценка должна быть от 1 до 10.',
  reactions_not_empty: 'Добавьте слово или смайлик.',
  not_ready: 'Не все участники готовы.',
  no_tracks: 'У каждого участника должно быть ровно три трека.',
  empty_evening: 'В вечере нет треков.',
  bad_mode: 'Неизвестный режим вечера.',
  bad_themes: 'Для тематического вечера нужно три разные темы.',
  theme_missing: 'В каждой теме должен быть трек от каждого участника.',
  theme_locked: 'Тема трека уже закреплена.',
  items_evening_owner_theme: 'В этой теме уже есть ваш трек.',
}

export function toBackendError(error: unknown): BackendError {
  if (error instanceof BackendError) return error
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : 'Что-то пошло не так. Попробуйте ещё раз.'

  const found = Object.keys(MESSAGES).find((key) => raw.includes(key))
  if (found) return new BackendError(MESSAGES[found], found)

  if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
    return new BackendError('Нет связи с сервером. Проверьте интернет.', 'network')
  }
  return new BackendError(raw, 'unknown')
}

export function describeError(error: unknown): string {
  return toBackendError(error).message
}
