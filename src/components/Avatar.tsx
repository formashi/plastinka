import { cn } from '../lib/cn'
import { AVATAR_VARIANTS, avatarVariant } from '../lib/avatar'

export function Avatar({
  seed,
  name,
  size = 38,
  className,
}: {
  seed: string
  name: string
  size?: number
  className?: string
}) {
  const index = avatarVariant(seed)
  const variant = AVATAR_VARIANTS[index]
  const detailed = size >= 26
  const hole = Math.max(2, Math.round(size * 0.06))

  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      data-avatar
      data-variant={index}
      className={cn('relative inline-block shrink-0 rounded-full', className)}
      style={{
        width: size,
        height: size,
        background: detailed
          ? 'repeating-radial-gradient(circle at 50% 50%, #1f1c18 0 1px, #0f0d0b 1px 3px)'
          : 'radial-gradient(circle at 38% 32%, #25201b, #0f0d0b 72%)',
      }}
    >
      <span
        aria-hidden
        className="absolute rounded-full"
        style={{
          inset: '27%',
          background: `radial-gradient(circle at 35% 30%, ${variant.light}, ${variant.label} 78%)`,
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.22)',
        }}
      />
      {detailed && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              'linear-gradient(125deg, transparent 30%, rgba(255,255,255,.16) 45%, transparent 52%)',
          }}
        />
      )}
      <span
        aria-hidden
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/80"
        style={{ width: hole, height: hole }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.10)' }}
      />
    </span>
  )
}
