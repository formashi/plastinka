import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, SectionLabel } from '../components/ui'
import { Screen, TopBar } from '../components/Layout'
import { CLASSIC_RULES, THEMED_RULES } from '../content/rules'

export function RulesScreen() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const themed = params.get('mode') === 'themed'
  const set = themed ? THEMED_RULES : CLASSIC_RULES

  return (
    <Screen>
      <TopBar
        onBack={() => navigate('/')}
        title="Правила"
        subtitle={themed ? 'По темам' : 'Классический'}
      />

      <header className="mt-2">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-amber">
          {set.kicker}
        </p>
        <h1 className="mt-2 text-balance text-[32px] leading-[1.05] tracking-tight">
          {set.title}
        </h1>
      </header>

      <Card className="mt-6 border-amber/20 bg-amber/5">
        <div className="space-y-3 text-[13.5px] leading-relaxed text-muted">
          {set.intro.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </Card>

      <section className="mt-8">
        <SectionLabel>Два режима</SectionLabel>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => navigate('/rules')}
            className={`rounded-2xl border p-4 text-left transition ${
              themed
                ? 'border-line bg-panel/80 hover:border-amber/30'
                : 'border-amber/25 bg-amber/5'
            }`}
          >
            <p className="font-serif text-[18px] leading-tight">Классический</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              Вы сами выбираете ровно три трека и ведёте их по очереди.
            </p>
          </button>
          <button
            type="button"
            onClick={() => navigate('/rules?mode=themed')}
            className={`rounded-2xl border p-4 text-left transition ${
              themed
                ? 'border-amber/25 bg-amber/5'
                : 'border-line bg-panel/80 hover:border-amber/30'
            }`}
          >
            <p className="font-serif text-[18px] leading-tight">По темам</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              «Пластинка» даёт 3 случайные темы, вы приносите по треку в каждую. После
              прослушивания остальные оценивают, насколько трек подошёл; трек вечера — по средней
              оценке.
            </p>
          </button>
        </div>
      </section>

      <section className="mt-8">
        <SectionLabel>Как это устроено</SectionLabel>
        <div className="grid gap-2 sm:grid-cols-3">
          {set.steps.map((step, index) => (
            <div key={step.title} className="rounded-2xl border border-line bg-panel/80 p-4">
              <p className="font-mono text-[11px] text-amber">
                {String(index + 1).padStart(2, '0')}
              </p>
              <p className="mt-2 font-serif text-[18px] leading-tight">{step.title}</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <SectionLabel>Правила</SectionLabel>
        <ol>
          {set.rules.map((rule, index) => (
            <li
              key={rule.title}
              className="grid grid-cols-[26px_1fr] gap-3 border-t border-line py-4 first:border-t-0 first:pt-0"
            >
              <span className="pt-0.5 font-mono text-[11px] text-amber">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <p className="font-serif text-[19px] leading-tight">{rule.title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{rule.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <Card className="mt-8 border-amber/20">
        <p className="text-balance font-serif text-[20px] leading-snug">{set.closing}</p>
        <Button className="mt-5 w-full" onClick={() => navigate('/')}>
          Понятно
        </Button>
      </Card>
    </Screen>
  )
}
