import { useTranslation } from 'react-i18next'
import type { CatalogueCase } from '../api/client'
import { IconClock, IconDifficulty, IconPeople } from '../components/Icons'
import { facts, type FactKey } from './catalogueFormat'

const ICONS: Record<FactKey, typeof IconClock> = { players: IconPeople, duration: IconClock, difficulty: IconDifficulty }

/** Players, duration and difficulty on one line of a catalogue folder: an icon each, the label for screen readers. */
export function CaseFacts({ item }: { item: CatalogueCase }) {
  const { t } = useTranslation()
  const rows = facts(item, t)
  if (rows.length === 0) return null
  return (
    <dl className="cat-facts">
      {rows.map(({ key, label, value }) => {
        const Icon = ICONS[key]
        return (
          <div key={key}>
            <dt>
              <Icon size={16} />
              <span className="sr-only">{label}</span>
            </dt>
            <dd>{value}</dd>
          </div>
        )
      })}
    </dl>
  )
}
