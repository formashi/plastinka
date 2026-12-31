import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  console.error('Нужны VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY (запускайте с --env-file=.env)')
  process.exit(1)
}

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`)
  console.log(`ok: ${message}`)
}

function check({ data, error }, what) {
  if (error) {
    console.error(`\n${what} error:`, error)
    throw new Error(error.message)
  }
  return data
}

function makeClient() {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function makeUser(name) {
  const sb = makeClient()
  const auth = check(await sb.auth.signInAnonymously(), `${name}: вход`)
  check(
    await sb.from('profiles').insert({ id: auth.user.id, first_name: name, tz: 'UTC' }),
    `${name}: профиль`,
  )
  return { sb, uid: auth.user.id, name }
}

const a = await makeUser('Тест А')
const b = await makeUser('Тест Б')

const roomRow = check(await a.sb.rpc('create_room'), 'create_room')
const room = Array.isArray(roomRow) ? roomRow[0] : roomRow
assert(room?.room_id && room?.secret, 'комната создана')

check(await b.sb.rpc('join_room', { p_secret: room.secret }), 'join_room')

const lobby = check(
  await a.sb
    .from('evenings')
    .select('*')
    .eq('room_id', room.room_id)
    .eq('status', 'lobby')
    .single(),
  'лобби',
)

for (const index of [1, 2, 3]) {
  check(
    await a.sb.from('items').insert({
      evening_id: lobby.id,
      owner_id: a.uid,
      title: 'Тестовый трек А' + index,
      artist: 'Артист А',
      url: 'https://open.spotify.com/track/test-a' + index,
      teaser: 'Тизер А',
      note: 'История А',
      question: 'Вопрос А?',
    }),
    'трек А' + index,
  )
  check(
    await b.sb.from('items').insert({
      evening_id: lobby.id,
      owner_id: b.uid,
      title: 'Тестовый трек Б' + index,
      artist: 'Артист Б',
      url: 'https://open.spotify.com/track/test-b' + index,
      teaser: 'Тизер Б',
      note: 'История Б',
      question: 'Вопрос Б?',
    }),
    'трек Б' + index,
  )
}

check(
  await a.sb
    .from('evening_members')
    .update({ ready: true })
    .eq('evening_id', lobby.id)
    .eq('user_id', a.uid),
  'готовность А',
)
check(
  await b.sb
    .from('evening_members')
    .update({ ready: true })
    .eq('evening_id', lobby.id)
    .eq('user_id', b.uid),
  'готовность Б',
)

check(await a.sb.rpc('start_evening', { p_evening: lobby.id }), 'start_evening')

const aItemsAfterStart = check(
  await a.sb.from('items').select('*').eq('evening_id', lobby.id),
  'треки А после старта',
)
const bItemsAfterStart = check(
  await b.sb.from('items').select('*').eq('evening_id', lobby.id),
  'треки Б после старта',
)
assert(aItemsAfterStart.length === 3, 'А видит только свои скрытые треки')
assert(bItemsAfterStart.length === 3, 'Б видит только свои скрытые треки')

const cards = check(
  await b.sb.rpc('get_cards', { p_evening: lobby.id }),
  'get_cards',
)
assert(cards.length === 6, 'карточки видят все шесть треков')

const aItem = aItemsAfterStart[0]
const bItem = bItemsAfterStart[0]

async function advance() {
  check(await a.sb.rpc('advance', { p_evening: lobby.id }), 'advance')
}

await advance()
await advance()

const bVisible = check(
  await b.sb.from('items').select('*').eq('evening_id', lobby.id),
  'треки Б после раскрытия первого',
)
assert(bVisible.length === 4, 'после listen Б видит первый чужой трек')

await advance()

check(
  await a.sb.from('reactions').insert({
    item_id: aItem.id,
    user_id: a.uid,
    word: 'тепло',
    emoji: '🔥',
  }),
  'реакция А на первый трек',
)
check(
  await b.sb.from('reactions').insert({
    item_id: aItem.id,
    user_id: b.uid,
    word: 'свет',
    emoji: '✨',
  }),
  'реакция Б на первый трек',
)

const firstReactions = check(
  await a.sb.from('reactions').select('*').eq('item_id', aItem.id),
  'реакции первого трека',
)
assert(firstReactions.length === 2, 'реакции первого трека видны после обоих ответов')
assert(firstReactions.every((row) => row.revealed_at), 'реакции раскрыты автоматически')

await advance()
await advance()
await advance()

await advance()
await advance()

check(
  await a.sb.from('reactions').insert({
    item_id: bItem.id,
    user_id: a.uid,
    word: 'ещё',
    emoji: '🌙',
  }),
  'реакция А на второй трек',
)
check(
  await b.sb.from('reactions').insert({
    item_id: bItem.id,
    user_id: b.uid,
    word: 'дальше',
    emoji: '💃',
  }),
  'реакция Б на второй трек',
)

await advance()
await advance()
await advance()

check(
  await a.sb
    .from('picks')
    .upsert({ evening_id: lobby.id, user_id: a.uid, item_id: aItem.id }),
  'выбор А',
)
check(
  await b.sb
    .from('picks')
    .upsert({ evening_id: lobby.id, user_id: b.uid, item_id: bItem.id }),
  'выбор Б',
)
check(
  await a.sb.from('closings').upsert({
    evening_id: lobby.id,
    user_id: a.uid,
    text: 'Строка А',
  }),
  'строка А',
)
check(
  await b.sb.from('closings').upsert({
    evening_id: lobby.id,
    user_id: b.uid,
    text: 'Строка Б',
  }),
  'строка Б',
)

await advance()

const archive = check(
  await b.sb
    .from('evenings')
    .select('*')
    .eq('id', lobby.id)
    .single(),
  'архив',
)
assert(archive.status === 'finished', 'вечер завершён')

const archiveItems = check(
  await b.sb.from('items').select('*').eq('evening_id', lobby.id),
  'треки в архиве',
)
const archiveReactions = check(
  await b.sb.from('reactions').select('*').in('item_id', archiveItems.map((item) => item.id)),
  'реакции в архиве',
)
const archivePicks = check(
  await b.sb.from('picks').select('*').eq('evening_id', lobby.id),
  'выборы в архиве',
)
const archiveClosings = check(
  await b.sb.from('closings').select('*').eq('evening_id', lobby.id),
  'строки в архиве',
)
assert(archiveItems.length === 6, 'в архиве все шесть треков')
assert(archiveReactions.length === 4, 'в архиве все реакции')
assert(archivePicks.length === 2, 'в архиве оба выбора')
assert(archiveClosings.length === 2, 'в архиве обе строки')

console.log('\nOK: бэкенд Supabase прошёл полный вечер')
