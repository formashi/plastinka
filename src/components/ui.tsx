import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { Close } from './icons'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

const variants: Record<Variant, string> = {
  primary:
    'bg-amber text-amber-ink hover:brightness-105 shadow-[0_8px_30px_-12px_color-mix(in_oklab,var(--amber)_60%,transparent)]',
  secondary: 'border border-line bg-panel2 text-ink hover:border-amber/40',
  ghost: 'text-muted hover:text-ink',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
}

const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 text-[13px]',
  md: 'h-11 px-5 text-sm',
  lg: 'h-12 px-6 text-[15px]',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/50',
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className,
      )}
    />
  )
}

export function Card({
  children,
  className,
  tone = 'default',
}: {
  children: ReactNode
  className?: string
  tone?: 'default' | 'soft'
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-line p-5',
        tone === 'default' ? 'bg-panel/90' : 'bg-panel2/70',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('block', className)}>
      <span className="mb-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.15em] text-muted">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs leading-snug text-muted/80">{hint}</span> : null}
    </div>
  )
}

const fieldClass =
  'w-full rounded-xl border border-line bg-bg/70 px-3.5 text-ink placeholder:text-muted/45 outline-none transition focus:border-amber/60 focus:ring-2 focus:ring-amber/15'

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cn(fieldClass, 'h-11', className)} />
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={cn(fieldClass, 'min-h-[92px] resize-y py-2.5 leading-relaxed', className)}
    />
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="rise safe-bottom max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-line bg-panel p-5 sm:max-w-lg sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-panel2 hover:text-ink"
          >
            <Close />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Toast({
  open,
  message,
  onClose,
}: {
  open: boolean
  message: ReactNode
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(onClose, 3200)
    return () => window.clearTimeout(timer)
  }, [open, onClose])

  if (!open) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex justify-center px-4"
    >
      <div className="rise max-w-sm rounded-2xl border border-amber/35 bg-panel px-4 py-3 text-center text-[13px] leading-snug shadow-[0_16px_40px_-16px_rgba(0,0,0,0.7)]">
        {message}
      </div>
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
      {children}
    </div>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">
      {children}
    </p>
  )
}

export function Chip({
  children,
  tone = 'default',
}: {
  children: ReactNode
  tone?: 'default' | 'amber' | 'muted'
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium',
        tone === 'amber' && 'bg-amber/15 text-amber',
        tone === 'muted' && 'bg-panel2 text-muted',
        tone === 'default' && 'border border-line text-muted',
      )}
    >
      {children}
    </span>
  )
}

export function EmptyState({
  title,
  children,
}: {
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-8 text-center">
      <p className="font-serif text-lg text-ink">{title}</p>
      {children ? <div className="mt-1.5 text-[13px] text-muted">{children}</div> : null}
    </div>
  )
}
