import { describe, expect, it } from 'vitest'
import { nextPhase } from './phase'
import type { Phase } from './types'

describe('nextPhase', () => {
  it('проходит полный цикл двух треков', () => {
    let phase: Phase = 'intro'
    let position = 1
    const seen: string[] = []

    for (let step = 0; step < 30; step += 1) {
      const transition = nextPhase(phase, position, 2)
      if (transition.finished) {
        seen.push('finished')
        break
      }
      phase = transition.phase
      position = transition.position
      seen.push(`${phase}:${position}`)
    }

    expect(seen).toEqual([
      'context:1',
      'listen:1',
      'react:1',
      'reveal:1',
      'question:1',
      'context:2',
      'listen:2',
      'react:2',
      'reveal:2',
      'question:2',
      'closing:2',
      'finished',
    ])
  })

  it('открывает трек при переходе к прослушиванию', () => {
    const transition = nextPhase('context', 1, 3)
    expect(transition.phase).toBe('listen')
    expect(transition.revealItem).toBe(true)
    expect(transition.revealReactions).toBe(false)
  })

  it('раскрывает реакции при переходе к раскрытию', () => {
    const transition = nextPhase('react', 2, 3)
    expect(transition.phase).toBe('reveal')
    expect(transition.revealReactions).toBe(true)
  })

  it('после последнего вопроса уходит в финал', () => {
    const transition = nextPhase('question', 3, 3)
    expect(transition.phase).toBe('closing')
    expect(transition.position).toBe(3)
  })

  it('завершает вечер из финала', () => {
    expect(nextPhase('closing', 3, 3).finished).toBe(true)
  })
})

describe('nextPhase тематического вечера', () => {
  const walk = (lastPosition: number) => {
    let phase: Phase = 'intro'
    let position = 1
    const seen: string[] = []

    for (let step = 0; step < 60; step += 1) {
      const transition = nextPhase(phase, position, lastPosition, 'themed')
      if (transition.finished) {
        seen.push('finished')
        break
      }
      phase = transition.phase
      position = transition.position
      seen.push(`${phase}:${position}`)
    }
    return seen
  }

  it('идёт listen → react → rate → reveal, без question', () => {
    expect(walk(1)).toEqual([
      'context:1',
      'listen:1',
      'react:1',
      'rate:1',
      'reveal:1',
      'closing:1',
      'finished',
    ])
  })

  it('после раскрытия переходит к следующему треку', () => {
    expect(walk(3).slice(0, 12)).toEqual([
      'context:1',
      'listen:1',
      'react:1',
      'rate:1',
      'reveal:1',
      'context:2',
      'listen:2',
      'react:2',
      'rate:2',
      'reveal:2',
      'context:3',
      'listen:3',
    ])
  })

  it('оценка раскрывается вместе с реакциями', () => {
    const transition = nextPhase('rate', 1, 1, 'themed')
    expect(transition.phase).toBe('reveal')
    expect(transition.revealReactions).toBe(true)
    expect(transition.revealRatings).toBe(true)
  })

  it('классический режим сохраняет вопрос', () => {
    const transition = nextPhase('reveal', 1, 2, 'classic')
    expect(transition.phase).toBe('question')
  })
})
