import { useState } from 'react'
import { describeError } from '../data/backend'
import { Button, ErrorNote, Input } from './ui'
import { Vinyl } from './Vinyl'

export function NameGate({ onSubmit }: { onSubmit: (name: string) => Promise<void> }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    const clean = name.trim()
    if (!clean) {
      setError('Введите имя — его увидят остальные участники.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(clean)
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-6">
      <Vinyl size={116} spinning />
      <div className="mt-7 w-full max-w-sm">
        <h1 className="text-center text-[30px] leading-tight">Как вас называть?</h1>
        <p className="mt-2 text-center text-[13px] leading-relaxed text-muted">
          Имя увидят остальные участники комнаты. Потом его можно изменить.
        </p>
        <div className="mt-5 space-y-3">
          {error && <ErrorNote>{error}</ErrorNote>}
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ваше имя"
            maxLength={40}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit()
            }}
          />
          <Button className="w-full" onClick={submit} loading={busy} disabled={!name.trim()}>
            Продолжить
          </Button>
        </div>
      </div>
    </div>
  )
}
