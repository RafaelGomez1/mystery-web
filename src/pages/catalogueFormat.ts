import type { TFunction } from 'i18next'
import type { CatalogueCase, Price } from '../api/client'

/** "16,99 €": the price from its minor unit, in the page language. */
export function formatPrice(price: Price, language: string): string {
  return new Intl.NumberFormat(language, { style: 'currency', currency: price.currency }).format(price.amountMinor / 100)
}

/** "3–6", or "4" when the case is for a fixed number of players. */
export function formatPlayers(players: NonNullable<CatalogueCase['players']>, t: TFunction): string {
  return players.min === players.max ? String(players.min) : t('catalogue.playersRange', players)
}

/** "~90 min" under two hours, then "~2 h" or "~2 h 30". */
export function formatDuration(minutes: number, t: TFunction): string {
  if (minutes < 120) return t('catalogue.minutes', { count: minutes })
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? t('catalogue.hours', { count: hours }) : t('catalogue.hoursMinutes', { hours, minutes: rest })
}

/** The synopsis split into its paragraphs (blank-line separated). */
export function paragraphs(text: string | undefined): string[] {
  return (text ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
}

export type FactKey = 'players' | 'duration' | 'difficulty'

/** The practical facts a group decides on, in a fixed order; a fact the catalogue does not send is left out. */
export function facts(item: CatalogueCase, t: TFunction): { key: FactKey; label: string; value: string }[] {
  const rows: { key: FactKey; label: string; value: string }[] = []
  if (item.players) rows.push({ key: 'players', label: t('catalogue.players'), value: formatPlayers(item.players, t) })
  if (item.durationMinutes) {
    rows.push({ key: 'duration', label: t('catalogue.duration'), value: formatDuration(item.durationMinutes, t) })
  }
  if (item.difficulty) rows.push({ key: 'difficulty', label: t('catalogue.difficulty'), value: item.difficulty })
  return rows
}
