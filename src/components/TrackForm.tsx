import { useEffect, useRef, useState } from 'react'
import type { ItemInput, TrackItem } from '../lib/types'
import { describeError } from '../data/backend'
import { fetchSpotifyMeta, normalizeSpotifyUrl } from '../lib/spotify'
import { Button, ErrorNote, Field, Input, Modal, Spinner, Textarea } from './ui'

const empty: ItemInput = {
  title: '',
  artist: '',
  url: '',
  teaser: '',
  note: '',
  question: '',
}

export function TrackForm({
  open,
  onClose,
  onSubmit,
  initial,
  themePrompt,
  themed = false,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (input: ItemInput) => Promise<void>
  initial?: TrackItem | null
  themePrompt?: string | null
  themed?: boolean
}) {
  const [form, setForm] = useState<ItemInput>(empty)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [lookup, setLookup] = useState<'idle' | 'loading' | 'done' | 'failed'>('idle')
  const autoFilled = useRef<{ title: string; artist: string } | null>(null)
  const lookedUp = useRef('')
  const lookupToken = useRef(0)

  useEffect(() => {
    if (!open) return
    setError(null)
    setLookup('idle')
    autoFilled.current = null
    lookedUp.current = ''
    lookupToken.current = 0
    setForm(
      initial
        ? {
            title: initial.title,
            artist: initial.artist,
            url: initial.url,
            teaser: initial.teaser,
            note: initial.note,
            question: initial.question,
          }
        : empty,
    )
  }, [open, initial])

  function update<K extends keyof ItemInput>(key: K, value: ItemInput[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    if (key === 'url') {
      lookedUp.current = ''
      if (lookup !== 'idle') setLookup('idle')
    }
  }

  async function hydrateFromUrl(value: string) {
    const normalized = normalizeSpotifyUrl(value)
    if (!normalized || lookedUp.current === normalized) return

    lookedUp.current = normalized
    lookupToken.current += 1
    const token = lookupToken.current
    setLookup('loading')

    const meta = await fetchSpotifyMeta(normalized)
    if (token !== lookupToken.current) return

    if (!meta) {
      setLookup('failed')
      return
    }

    setForm((current) => {
      const auto = autoFilled.current
      const next = { ...current }
      const titleUntouched =
        !current.title.trim() || (auto !== null && current.title === auto.title)
      const artistUntouched =
        !current.artist.trim() || (auto !== null && current.artist === auto.artist)
      if (titleUntouched) next.title = meta.title
      if (artistUntouched && meta.artist) next.artist = meta.artist
      return next
    })
    autoFilled.current = { title: meta.title, artist: meta.artist }
    setLookup('done')
  }

  async function submit() {
    setError(null)
    if (!form.title.trim()) {
      setError('Добавьте название трека.')
      return
    }
    if (!form.url.trim()) {
      setError('Добавьте ссылку на трек.')
      return
    }
    try {
      const parsed = new URL(form.url.trim())
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('scheme')
      }
    } catch {
      setError('Ссылка должна начинаться с http:// или https://')
      return
    }
    if (!form.note.trim() && !themed) {
      setError('Расскажите, почему этот трек здесь — это главное.')
      return
    }

    setBusy(true)
    try {
      await onSubmit({
        title: form.title.trim(),
        artist: form.artist.trim(),
        url: form.url.trim(),
        teaser: themed ? '' : form.teaser.trim(),
        note: themed ? '' : form.note.trim(),
        question: themed ? '' : form.question.trim(),
      })
      onClose()
    } catch (cause) {
      setError(describeError(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Изменить трек' : 'Новый трек'}>
      <div className="space-y-4">
        {error && <ErrorNote>{error}</ErrorNote>}
        {themePrompt && (
          <div className="rounded-xl border border-amber/25 bg-amber/5 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber">
              Тема раунда
            </p>
            <p className="mt-0.5 text-[13px] leading-snug">{themePrompt}</p>
          </div>
        )}
        <Field
          label="Ссылка на трек"
          hint="Вставьте ссылку Spotify — название и исполнитель подставятся сами."
        >
          <Input
            value={form.url}
            onChange={(event) => update('url', event.target.value)}
            onPaste={(event) => {
              const text = event.clipboardData.getData('text').trim()
              const normalized = normalizeSpotifyUrl(text)
              if (!normalized) return
              event.preventDefault()
              update('url', normalized)
              void hydrateFromUrl(normalized)
            }}
            onBlur={(event) => {
              const raw = event.target.value.trim()
              const normalized = normalizeSpotifyUrl(raw)
              if (!normalized) {
                setLookup('idle')
                return
              }
              if (normalized !== raw) update('url', normalized)
              void hydrateFromUrl(normalized)
            }}
            placeholder="https://open.spotify.com/track/…"
            inputMode="url"
          />
          {lookup === 'loading' && (
            <p className="mt-1.5 flex items-center gap-2 text-xs text-amber">
              <Spinner className="h-3 w-3" /> Определяем трек…
            </p>
          )}
          {lookup === 'done' && (
            <p className="mt-1.5 text-xs text-muted">
              Название и исполнитель подставлены из Spotify.
            </p>
          )}
          {lookup === 'failed' && (
            <p className="mt-1.5 text-xs text-muted">
              Не удалось определить автоматически — впишите название и исполнителя вручную.
            </p>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Исполнитель">
            <Input
              value={form.artist}
              onChange={(event) => update('artist', event.target.value)}
              placeholder="Kavinsky"
              maxLength={120}
            />
          </Field>
          <Field label="Название">
            <Input
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              placeholder="Например, Nightcall"
              maxLength={120}
            />
          </Field>
        </div>
        {!themed && (
          <>
            <Field
              label="Тизер для остальных"
              hint="Одна строка без названия и исполнителя. Её увидят до прослушивания."
            >
              <Input
                value={form.teaser}
                onChange={(event) => update('teaser', event.target.value)}
                placeholder="Ночная дорога, которая никуда не ведёт"
                maxLength={140}
              />
            </Field>
            <Field
              label="Почему этот трек"
              hint="Что он для тебя значит. Это раскроется после прослушивания."
            >
              <Textarea
                value={form.note}
                onChange={(event) => update('note', event.target.value)}
                placeholder="Слушал его в тот год, когда мы познакомились…"
                maxLength={1200}
              />
            </Field>
            <Field label="Вопрос остальным" hint="Необязательно. Прозвучит в конце разбора.">
              <Input
                value={form.question}
                onChange={(event) => update('question', event.target.value)}
                placeholder="Что ты слышишь в этом треке?"
                maxLength={200}
              />
            </Field>
          </>
        )}
        <div className="flex gap-3 pt-1">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>
            Отмена
          </Button>
          <Button className="flex-1" onClick={submit} loading={busy}>
            {initial ? 'Сохранить' : 'Добавить'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
