import { config } from '../config'

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** The join link carries the code in the fragment so it stays out of server logs. */
export function joinLink(code: string): string {
  return `${config.publicAppUrl}/join#code=${encodeURIComponent(code)}`
}
