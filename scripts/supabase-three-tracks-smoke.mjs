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

const a = await user('Правило А')
const b = await user('Правило Б')

const roomRow = check(await a.sb.rpc('create_room'), 'create_room')
const room = Array.isArray(roomRow) ? roomRow[0] : roomRow
check(await b.sb.rpc('join_room', { p_secret: room.secret }), 'join_room')

const lobby = check(
  await a.sb.from('evenings').select('*').eq('room_id', room.room_id).eq('status', 'lobby').single(),
  'лобби',
)

async function addTrack(userRef, index) {
  check(
    await userRef.sb.from('items').insert({
      evening_id: lobby.id,
      owner_id: userRef.uid,
      title: `Правило ${index}`,
      url: `https://open.spotify.com/track/rule-${index}`,
      note: 'История',
    }),
    `трек ${userRef.name} ${index}`,
  )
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

await addTrack(a, 1)
const oneTrack = await a.sb.rpc('start_evening', { p_evening: lobby.id })
assert(Boolean(oneTrack.error), 'старт с одним треком запрещён')

await addTrack(a, 2)
await addTrack(b, 1)
await addTrack(b, 2)
const twoTracks = await a.sb.rpc('start_evening', { p_evening: lobby.id })
assert(Boolean(twoTracks.error), 'старт с двумя треками запрещён')

await addTrack(a, 3)
await addTrack(b, 3)
const threeTracks = await a.sb.rpc('start_evening', { p_evening: lobby.id })
assert(!threeTracks.error, 'старт ровно с тремя треками разрешён')

const state = check(
  await a.sb.from('evenings').select('status, phase').eq('id', lobby.id).single(),
  'состояние',
)
assert(state.status === 'live' && state.phase === 'intro', 'вечер начался')

const cards = check(await a.sb.rpc('get_cards', { p_evening: lobby.id }), 'get_cards')
assert(cards.length === 6, 'шесть карточек')

console.log('\nOK: классический вечер требует ровно три трека у каждого')
