import type { ReactNode } from 'react'
import { cn } from '../lib/cn'
import { ArrowLeft } from './icons'

export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-auto w-full max-w-[680px] px-4 pb-32 safe-top', className)}>
      {children}
    </div>
  )
}

export function TopBar({
  title,
  subtitle,
  onBack,
  right,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  onBack?: () => void
  right?: ReactNode
}) {
  return (
    <header className="relative z-20 mb-5 flex items-center gap-3 pt-1">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Назад"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-panel/70 text-muted transition hover:text-ink active:scale-95"
        >
          <ArrowLeft />
        </button>
      )}
      <div className="min-w-0 flex-1">
        {title && <p className="truncate text-[15px] font-medium">{title}</p>}
        {subtitle && (
          <p className="truncate text-[11px] uppercase tracking-[0.14em] text-muted">{subtitle}</p>
        )}
      </div>
      {right}
    </header>
  )
}

export function StickyBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[680px] items-center gap-3 px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3">
        {children}
      </div>
    </div>
  )
}
