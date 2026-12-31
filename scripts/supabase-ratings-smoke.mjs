import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) throw new Error('Нужны VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY')

function assert(value, message) {
  if (!value) throw new Error(`FAIL: ${message}`)
  console.log(`ok: ${message}`)
}

function check({ data, error }, what) {
  if (error) {
    console.error(`\n${what}:`, error)
    throw new Error(error.message)
  }
  return data
}

function client() {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function user(name) {
  const sb = client()
  const auth = check(await sb.auth.signInAnonymously(), `${name}: вход`)
  check(await sb.from('profiles').insert({ id: auth.user.id, first_name: name, tz: 'UTC' }), `${name}: профиль`)
  return { sb, uid: auth.user.id, name }
}

const a = await user('Оценка А')
const b = await user('Оценка Б')
const prompts = ['Оценка тема 1', 'Оценка тема 2', 'Оценка тема 3']

const roomRow = check(await a.sb.rpc('create_room', { p_mode: 'themed', p_themes: prompts }), 'create_room')
const room = Array.isArray(roomRow) ? roomRow[0] : roomRow
check(await b.sb.rpc('join_room', { p_secret: room.secret }), 'join_room')

const lobby = check(
  await a.sb.from('evenings').select('*').eq('room_id', room.room_id).eq('status', 'lobby').single(),
  'лобби',
)

const themes = check(
  await a.sb.from('evening_themes').select('*').eq('evening_id', lobby.id).order('round_index'),
  'темы',
)

const created = []
for (const theme of themes) {
  for (const u of [a, b]) {
    const rows = check(
      await u.sb
        .from('items')
        .insert({
          evening_id: lobby.id,
          owner_id: u.uid,
          theme_id: theme.id,
          title: `${u.name} ${theme.round_index}`,
          artist: 'Артист',
          url: 'https://open.spotify.com/track/themed',
        })
        .select('*'),
      `трек ${u.name} раунд ${theme.round_index}`,
    )
    created.push({ item: rows[0], owner: u })
  }
}

for (const u of [a, b]) {
  check(
    await u.sb
      .from('evening_members')
      .update({ ready: true })
      .eq('evening_id', lobby.id)
      .eq('user_id', u.uid),
    `готовность ${u.name}`,
  )
}

check(await a.sb.rpc('start_evening', { p_evening: lobby.id }), 'start_evening')

for (const phase of ['intro', 'context', 'listen']) {
  check(await a.sb.rpc('advance', { p_evening: lobby.id }), `advance ${phase}`)
}

const phaseNow = check(
  await a.sb.from('evenings').select('phase, current_position').eq('id', lobby.id).single(),
  'фаза',
)
assert(phaseNow.phase === 'react', 'themed вечер перешёл в reaction')

const cards = check(await a.sb.rpc('get_cards', { p_evening: lobby.id }), 'get_cards')
const first = cards.find((card) => card.position === 1)
const owner = created.find((entry) => entry.item.id === first.item_id).owner
const rater = owner.uid === a.uid ? b : a

const ownRating = await owner.sb.from('ratings').insert({ item_id: first.item_id, user_id: owner.uid, score: 5 })
assert(Boolean(ownRating.error), 'свой трек оценить нельзя')
assert(typeof first.rating_count === 'number', 'card.rating_count есть')

const earlyRating = await rater.sb.from('ratings').insert({ item_id: first.item_id, user_id: rater.uid, score: 6 })
assert(Boolean(earlyRating.error), 'до фазы оценки ставить нельзя')

check(await a.sb.rpc('advance', { p_evening: lobby.id }), 'advance react → rate')
const phaseRate = check(
  await a.sb.from('evenings').select('phase').eq('id', lobby.id).single(),
  'фаза rate',
)
assert(phaseRate.phase === 'rate', 'тема вечера перешла в оценку')

const scored = check(
  await rater.sb.from('ratings').insert({ item_id: first.item_id, user_id: rater.uid, score: 9 }).select('*'),
  'оценка',
)
const revealed = check(
  await owner.sb.from('ratings').select('*').eq('item_id', first.item_id),
  'раскрытие оценки',
)
assert(revealed.length === 1, 'владелец видит оценку после голосования')
assert(Boolean(revealed[0].revealed_at), 'оценка раскрыта автоматически')
assert(scored[0].score === 9, 'оценка сохранена')

check(await a.sb.rpc('advance', { p_evening: lobby.id }), 'advance rate → reveal')
const phaseReveal = check(
  await a.sb.from('evenings').select('phase').eq('id', lobby.id).single(),
  'фаза reveal',
)
assert(phaseReveal.phase === 'reveal', 'оценка ведёт в раскрытие')

check(await a.sb.rpc('advance', { p_evening: lobby.id }), 'advance reveal → next')
const phaseNext = check(
  await a.sb.from('evenings').select('phase, current_position').eq('id', lobby.id).single(),
  'следующий трек',
)
assert(phaseNext.phase === 'context' && phaseNext.current_position === 2, 'в themed после раскрытия — следующий трек')

console.log('\nOK: оценки, фазы и защита в Supabase работают')
