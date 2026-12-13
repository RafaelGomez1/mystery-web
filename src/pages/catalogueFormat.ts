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

/** "Asesinato" for `MURDER`: the label of a genre code. An unknown code shows as sent. */
export function genreLabel(code: string, t: TFunction): string {
  return t(`catalogue.genres.${code}`, { defaultValue: code })
}

/** "Difícil" for `HARD`: the label of a difficulty code. An unknown code shows as sent. */
export function difficultyLabel(code: string, t: TFunction): string {
  return t(`catalogue.difficulties.${code}`, { defaultValue: code })
}

export type FactKey = 'players' | 'duration' | 'difficulty'

/** How demanding a fact reads, 1 (light) to 3 (heavy): the louder the level, the more it stands out. */
export type FactLevel = 1 | 2 | 3

export type Fact = { key: FactKey; label: string; value: string; level?: FactLevel }

const DIFFICULTY_LEVELS: Record<string, FactLevel> = { EASY: 1, MEDIUM: 2, HARD: 3 }

/** 1 for an `EASY` case up to 3 for `HARD`; an unknown code has no level (no meter, no colour). */
export function difficultyLevel(code: string): FactLevel | undefined {
  return DIFFICULTY_LEVELS[code]
}

/** 1 under 90 minutes, 2 up to two hours, 3 beyond. */
export function durationLevel(minutes: number): FactLevel {
  if (minutes < 90) return 1
  return minutes <= 120 ? 2 : 3
}

/** The practical facts a group decides on, in a fixed order; a fact the catalogue does not send is left out. */
export function facts(item: Partial<Pick<CatalogueCase, 'players' | 'durationMinutes' | 'difficulty'>>, t: TFunction): Fact[] {
  const rows: Fact[] = []
  if (item.players) rows.push({ key: 'players', label: t('catalogue.players'), value: formatPlayers(item.players, t) })
  if (item.durationMinutes) {
    rows.push({
      key: 'duration',
      label: t('catalogue.duration'),
      value: formatDuration(item.durationMinutes, t),
      level: durationLevel(item.durationMinutes),
    })
  }
  if (item.difficulty) {
    rows.push({
      key: 'difficulty',
      label: t('catalogue.difficulty'),
      value: difficultyLabel(item.difficulty, t),
      level: difficultyLevel(item.difficulty),
    })
  }
  return rows
}
