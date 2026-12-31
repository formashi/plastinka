import type { EveningMode, Phase } from './types'

export interface Transition {
  phase: Phase
  position: number
  revealItem: boolean
  revealReactions: boolean
  revealRatings: boolean
  finished: boolean
}

export const PHASE_LABELS: Record<Phase, string> = {
  intro: 'Начало',
  context: 'Заявка',
  listen: 'Слушаем',
  react: 'Первая реакция',
  rate: 'Оценка',
  reveal: 'Раскрытие',
  question: 'Вопрос',
  closing: 'Финал',
}

export const PHASE_ORDER: Phase[] = [
  'intro',
  'context',
  'listen',
  'react',
  'rate',
  'reveal',
  'question',
  'closing',
]

export function nextPhase(
  phase: Phase,
  position: number,
  lastPosition: number,
  mode: EveningMode = 'classic',
): Transition {
  const base = {
    position,
    revealItem: false,
    revealReactions: false,
    revealRatings: false,
    finished: false,
  }
  const themed = mode === 'themed'

  switch (phase) {
    case 'intro':
      return { ...base, phase: 'context' }
    case 'context':
      return { ...base, phase: 'listen', revealItem: true }
    case 'listen':
      return { ...base, phase: 'react' }
    case 'react':
      if (themed) return { ...base, phase: 'rate' }
      return { ...base, phase: 'reveal', revealReactions: true }
    case 'rate':
      return {
        ...base,
        phase: 'reveal',
        revealReactions: true,
        revealRatings: true,
      }
    case 'reveal':
      if (themed) {
        if (position < lastPosition) {
          return { ...base, phase: 'context', position: position + 1 }
        }
        return { ...base, phase: 'closing' }
      }
      return { ...base, phase: 'question' }
    case 'question':
      if (position < lastPosition) {
        return { ...base, phase: 'context', position: position + 1 }
      }
      return { ...base, phase: 'closing' }
    case 'closing':
      return { ...base, phase: 'closing', finished: true }
    default:
      return { ...base, phase: 'intro' }
  }
}

export function phaseProgress(phase: Phase): number {
  return PHASE_ORDER.indexOf(phase) + 1
}
