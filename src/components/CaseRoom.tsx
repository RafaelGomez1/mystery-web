import type { ReactNode } from 'react'

/** Desk backdrop of the Lead's archive pages (Mis casos, Catálogo, case page): a lamp spot behind the content only. */
export function CaseRoom({ children }: { children: ReactNode }) {
  return <div className="lead-room case-room">{children}</div>
}
