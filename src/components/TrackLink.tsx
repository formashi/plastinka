import { openExternal } from '../lib/telegram'
import { Button } from './ui'
import { ExternalLink } from './icons'

export function TrackLink({ url, className }: { url: string; className?: string }) {
  let host = 'трек'
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    // ignore
  }

  return (
    <Button
      variant="secondary"
      className={className}
      onClick={() => {
        if (!openExternal(url)) window.alert('Ссылка выглядит некорректной.')
      }}
    >
      <ExternalLink size={16} />
      Открыть трек · {host}
    </Button>
  )
}
