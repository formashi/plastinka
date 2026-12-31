import type { ItemCard } from '../lib/types'
import { cn } from '../lib/cn'

export function ProgressRail({ cards, current }: { cards: ItemCard[]; current: number }) {
  const sorted = [...cards].sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
  return (
    <div className="flex items-center gap-1.5" aria-label={`Трек ${current} из ${sorted.length}`}>
      {sorted.map((card) => {
        const active = card.position === current
        const passed = (card.position ?? 0) < current
        return (
          <span
            key={card.id}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              active ? 'bg-amber' : passed ? 'bg-amber/40' : 'bg-line',
            )}
          />
        )
      })}
    </div>
  )
}
