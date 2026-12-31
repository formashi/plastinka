import { cn } from '../lib/cn'

export function Vinyl({
  size = 220,
  spinning = false,
  waves = false,
}: {
  size?: number
  spinning?: boolean
  waves?: boolean
}) {
  return (
    <div className="relative aspect-square select-none" style={{ width: size }} aria-hidden>
      {waves && (
        <div className="pointer-events-none absolute inset-0">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="vinyl-wave absolute inset-0 rounded-full"
              style={{ animationDelay: `${index * 2.2}s` }}
            />
          ))}
        </div>
      )}

      <div className={cn('relative h-full w-full', spinning && 'vinyl-spin')} aria-hidden>
        <div
          className="absolute inset-0 rounded-full shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]"
          style={{
            background:
              'repeating-radial-gradient(circle at 50% 50%, #1b1b1b 0 2px, #101010 2px 5px)',
            boxShadow: 'inset 0 0 40px rgba(0,0,0,.9)',
          }}
        />
        <div className="absolute inset-0 rounded-full ring-1 ring-white/10" />
        <div className="absolute inset-[34%] rounded-full bg-amber" />
        <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/80" />
        <div
          className="pointer-events-none absolute inset-0 rounded-full opacity-40"
          style={{
            background:
              'linear-gradient(125deg, transparent 30%, rgba(255,255,255,.18) 45%, transparent 52%)',
          }}
        />
      </div>
    </div>
  )
}
