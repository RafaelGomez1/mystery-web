import { isLocalUrl } from './api'
import type { CaseBody } from './caseModel'

const TARGET_KEY = 'admin.target'
const DRAFTS_KEY = 'admin.drafts'

export type TargetKind = 'local' | 'prod' | 'custom'
export type Target = { kind: TargetKind; url: string }

/** Optional preset for the prod API, set in `.env.local`. */
export const PROD_URL = (import.meta.env.VITE_ADMIN_PROD_URL as string | undefined) ?? ''
export const LOCAL_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080'

export const presetUrl = (kind: TargetKind) => (kind === 'local' ? LOCAL_URL : kind === 'prod' ? PROD_URL : '')

export function loadTarget(): Target {
  try {
    const stored = JSON.parse(localStorage.getItem(TARGET_KEY) ?? 'null') as Target | null
    if (stored && typeof stored.url === 'string' && ['local', 'prod', 'custom'].includes(stored.kind)) return stored
  } catch {
    // fall through to the default
  }
  return { kind: 'local', url: LOCAL_URL }
}

export const saveTarget = (target: Target) => localStorage.setItem(TARGET_KEY, JSON.stringify(target))

/** A case made or tracked from this page. The API cannot list drafts or return a stored case, so this is the memory. */
export type StoredCase = {
  id: string
  caseReference?: string
  title: string
  price?: { amountMinor: number; currency: string }
  status: 'draft' | 'live'
  body?: CaseBody
}

type Drafts = Record<string, StoredCase[]>

function readDrafts(): Drafts {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? '{}') as Drafts
    return typeof value === 'object' && value !== null ? value : {}
  } catch {
    return {}
  }
}

export const loadDrafts = (baseUrl: string): StoredCase[] => readDrafts()[baseUrl] ?? []

export function saveDrafts(baseUrl: string, cases: StoredCase[]) {
  localStorage.setItem(DRAFTS_KEY, JSON.stringify({ ...readDrafts(), [baseUrl]: cases }))
}

export const targetIsLocal = (target: Target) => target.kind === 'local' || isLocalUrl(target.url)
