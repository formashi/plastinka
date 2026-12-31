import type { CSSProperties } from 'react'

type FlakeStyle = CSSProperties & { '--drift': string }

const FLAKES = Array.from({ length: 28 }, (_, index) => {
  const rand = (salt: number) => {
    const value = Math.sin((index + 1) * salt) * 10000
    return value - Math.floor(value)
  }
  return {
    left: rand(12.9898) * 100,
    size: 2 + rand(78.233) * 3,
    duration: 9 + rand(37.719) * 12,
    delay: -rand(93.989) * 20,
    drift: (rand(53.271) - 0.5) * 48,
    opacity: 0.18 + rand(11.174) * 0.4,
  }
})

export function Snowfall() {
  return (
    <div className="snowfall" aria-hidden="true">
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className="snowfall-flake"
          style={
            {
              left: `${flake.left}%`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--drift': `${flake.drift}px`,
            } as FlakeStyle
          }
        />
      ))}
    </div>
  )
}
