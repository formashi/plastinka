import { lookupSpotify } from '../_lib/spotify'

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=3600',
  'Access-Control-Allow-Origin': '*',
}

export const onRequestGet = async (context: { request: Request }): Promise<Response> => {
  const url = new URL(context.request.url).searchParams.get('url') ?? ''
  const meta = await lookupSpotify(url)
  return new Response(JSON.stringify(meta ?? { error: 'not_found' }), {
    status: meta ? 200 : 404,
    headers,
  })
}
