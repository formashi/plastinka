import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

async function hmac(key: Uint8Array, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    new TextEncoder().encode(message),
  )
  return new Uint8Array(signature)
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

interface ParsedInitData {
  params: URLSearchParams
  dataCheckString: string
  hash: string
}

function parseInitData(initData: string): ParsedInitData | null {
  const params = new URLSearchParams(initData)
  const hash = params.get('hash')
  if (!hash) return null
  params.delete('hash')

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')

  return { params, dataCheckString, hash }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const botToken = Deno.env.get('BOT_TOKEN')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!botToken || !supabaseUrl || !serviceKey) {
    return json({ error: 'server_not_configured' }, 500)
  }

  let payload: { initData?: string; tz?: string }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'bad_json' }, 400)
  }

  const initData = payload.initData ?? ''
  if (!initData) return json({ error: 'init_data_required' }, 400)

  const parsed = parseInitData(initData)
  if (!parsed) return json({ error: 'bad_init_data' }, 401)

  const secret = await hmac(new TextEncoder().encode('WebAppData'), botToken)
  const expected = toHex(await hmac(secret, parsed.dataCheckString))
  if (expected !== parsed.hash) return json({ error: 'invalid_signature' }, 401)

  const authDate = Number(parsed.params.get('auth_date') ?? 0)
  if (!authDate || Date.now() / 1000 - authDate > 60 * 60 * 48) {
    return json({ error: 'init_data_expired' }, 401)
  }

  let tgUser: {
    id: number
    first_name?: string
    last_name?: string
    username?: string
    photo_url?: string
  }
  try {
    tgUser = JSON.parse(parsed.params.get('user') ?? '{}')
  } catch {
    return json({ error: 'bad_user' }, 400)
  }
  if (!tgUser?.id) return json({ error: 'bad_user' }, 400)

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!token) return json({ error: 'unauthorized' }, 401)

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401)

  const name =
    [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') ||
    tgUser.username ||
    'Гость'

  const profile = {
    id: userData.user.id,
    tg_id: tgUser.id,
    first_name: name,
    username: tgUser.username ?? null,
    photo_url: tgUser.photo_url ?? null,
    tz: payload.tz ?? null,
  }

  const { error } = await admin.from('profiles').upsert(profile, { onConflict: 'id' })
  if (error) {
    // tg_id уже занят другим профилем (например, после переустановки) — сохраняем без него
    const { error: retryError } = await admin
      .from('profiles')
      .upsert({ ...profile, tg_id: null }, { onConflict: 'id' })
    if (retryError) return json({ error: retryError.message }, 500)
  }

  return json({ ok: true, name })
})
