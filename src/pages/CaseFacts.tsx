import { useTranslation } from 'react-i18next'
import type { CatalogueCase } from '../api/client'
import { IconClock, IconDifficulty, IconDifficultyMeter, IconPeople } from '../components/Icons'
import { facts, type Fact, type FactKey } from './catalogueFormat'

const ICONS: Record<FactKey, typeof IconClock> = { players: IconPeople, duration: IconClock, difficulty: IconDifficulty }

/** A fact's icon: a known difficulty draws its level as a meter, everything else its plain glyph. */
export function FactIcon({ fact, size }: { fact: Fact; size: number }) {
  if (fact.key === 'difficulty' && fact.level) return <IconDifficultyMeter size={size} />
  const Icon = ICONS[fact.key]
  return <Icon size={size} />
}

/** Players, duration and difficulty on one line of a catalogue folder: an icon each, the label for screen readers. */
export function CaseFacts({ item }: { item: CatalogueCase }) {
  const { t } = useTranslation()
  const rows = facts(item, t)
  if (rows.length === 0) return null
  return (
    <dl className="cat-facts">
      {rows.map((fact) => (
        <div key={fact.key} data-fact={fact.key} data-level={fact.level}>
          <dt>
            <FactIcon fact={fact} size={16} />
            <span className="sr-only">{fact.label}</span>
          </dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}
