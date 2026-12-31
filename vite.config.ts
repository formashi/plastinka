import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, type Plugin } from 'vite'
import { lookupSpotify } from './functions/_lib/spotify.ts'

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version: string }

const buildDate = new Date().toISOString()

async function spotifyHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost').searchParams.get('url') ?? ''
  try {
    const meta = await lookupSpotify(url)
    res.statusCode = meta ? 200 : 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(meta ?? { error: 'not_found' }))
  } catch {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'lookup_failed' }))
  }
}

function spotifyApi(): Plugin {
  return {
    name: 'spotify-meta-api',
    configureServer(server) {
      server.middlewares.use('/api/spotify', spotifyHandler)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/spotify', spotifyHandler)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), spotifyApi()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  server: {
    host: true,
  },
})
