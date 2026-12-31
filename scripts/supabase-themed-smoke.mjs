import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  console.error('Нужны VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY (--env-file=.env)')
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

const a = await makeUser('Тема А')
const b = await makeUser('Тема Б')
const prompts = ['Тема первая', 'Тема вторая', 'Тема третья']

const roomRow = check(
  await a.sb.rpc('create_room', { p_mode: 'themed', p_themes: prompts }),
  'create_room themed',
)
const room = Array.isArray(roomRow) ? roomRow[0] : roomRow
assert(room?.room_id && room?.secret, 'тематическая комната создана')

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
assert(lobby.mode === 'themed', 'вечер в тематическом режиме')

const themeRows = check(
  await a.sb
    .from('evening_themes')
    .select('*')
    .eq('evening_id', lobby.id)
    .order('round_index'),
  'темы',
)
assert(themeRows.length === 3, 'в вечере три темы')
assert(
  themeRows.map((theme) => theme.prompt).join('|') === prompts.join('|'),
  'темы сохранены в выбранном порядке',
)

for (const theme of themeRows) {
  for (const user of [a, b]) {
    check(
      await user.sb.from('items').insert({
        evening_id: lobby.id,
        owner_id: user.uid,
        theme_id: theme.id,
        title: `${user.name} · тема ${theme.round_index}`,
        artist: 'Артист',
        url: 'https://open.spotify.com/track/themed',
        teaser: `Тизер ${theme.round_index}`,
        note: 'История',
        question: 'Вопрос?',
      }),
      `трек ${user.name} в теме ${theme.round_index}`,
    )
  }
}

const secondTheme = themeRows[1]
const duplicate = await a.sb.from('items').insert({
  evening_id: lobby.id,
  owner_id: a.uid,
  theme_id: secondTheme.id,
  title: 'Дубликат',
  url: 'https://open.spotify.com/track/dup',
})
assert(Boolean(duplicate.error), 'второй трек в ту же тему запрещён')

for (const user of [a, b]) {
  check(
    await user.sb
      .from('evening_members')
      .update({ ready: true })
      .eq('evening_id', lobby.id)
      .eq('user_id', user.uid),
    `готовность ${user.name}`,
  )
}

const memberRows = check(
  await a.sb
    .from('room_members')
    .select('user_id, joined_at')
    .eq('room_id', room.room_id)
    .order('joined_at', { ascending: true })
    .order('user_id', { ascending: true }),
  'порядок участников',
)
const memberOrder = memberRows.map((row) => row.user_id)

check(await a.sb.rpc('start_evening', { p_evening: lobby.id }), 'start_evening')

const cards = check(
  await a.sb.rpc('get_cards', { p_evening: lobby.id }),
  'get_cards',
)
const sorted = [...cards].sort((x, y) => (x.position ?? 0) - (y.position ?? 0))
assert(sorted.length === 6, 'шесть карточек')
assert(
  sorted.every((card) => card.theme_id && card.round_index),
  'у карточек есть тема и раунд',
)

const expected = themeRows.flatMap((theme) =>
  memberOrder.map((uid) => `${theme.id}:${uid}`),
)
const actual = sorted.map((card) => `${card.theme_id}:${card.owner_id}`)
assert(actual.join('|') === expected.join('|'), 'порядок: раунд → участники')
assert(
  sorted.every((card, index) => card.position === index + 1),
  'позиции идут подряд с единицы',
)

console.log('\nOK: тематическая миграция и порядок раундов работают')
