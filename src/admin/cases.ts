import type { CatalogueSummary } from './api'
import type { StoredCase } from './storage'

export type CaseRecord = StoredCase

/** The live list from the API plus the cases remembered in this browser. The API wins; a stored body is kept. */
export function mergeCases(live: CatalogueSummary[] | undefined, stored: StoredCase[]): CaseRecord[] {
  const byId = new Map(stored.map((item) => [item.id, item]))
  const records: CaseRecord[] = (live ?? []).map((item) => ({
    id: item.id,
    caseReference: item.caseReference,
    title: item.title,
    price: item.price,
    status: 'live',
    body: byId.get(item.id)?.body,
  }))
  const liveIds = new Set(records.map((item) => item.id))
  for (const item of stored) if (!liveIds.has(item.id)) records.push({ ...item, status: 'draft' })
  return records
}

export function priceLabel(price: CaseRecord['price']): string {
  if (!price) return '—'
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: price.currency }).format(price.amountMinor / 100)
  } catch {
    return `${(price.amountMinor / 100).toFixed(2)} ${price.currency}`
  }
}

export function matches(record: CaseRecord, query: string): boolean {
  const q = query.trim().toLowerCase()
  return q === '' || `${record.title} ${record.caseReference ?? ''} ${record.id}`.toLowerCase().includes(q)
}
