import { Field, Textarea } from './ui'

export type NoteStatus = 'idle' | 'saving' | 'saved' | 'error'

export function NoteEditor({
  value,
  status,
  disabled,
  onChange,
  onBlur,
  onRetry,
}: {
  value: string
  status: NoteStatus
  disabled?: boolean
  onChange: (value: string) => void
  onBlur: () => void
  onRetry: () => void
}) {
  return (
    <Field label="Заметка для себя" hint="Её увидят все только в архиве после вечера.">
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        placeholder="Пара мыслей, которые не хочется потерять…"
        maxLength={2000}
      />
      <div className="mt-1.5 min-h-[16px] text-[11.5px] leading-snug text-muted">
        {status === 'saving' && 'Сохраняем…'}
        {status === 'saved' && 'Сохранено'}
        {status === 'error' && (
          <span className="text-danger">
            Не удалось сохранить.{' '}
            <button type="button" className="underline underline-offset-2" onClick={onRetry}>
              Повторить
            </button>
          </span>
        )}
      </div>
    </Field>
  )
}
