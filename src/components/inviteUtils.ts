import { config } from '../config'

/** The join link carries the code in the fragment so it stays out of server logs. */
export function joinLink(code: string): string {
  return `${config.publicAppUrl}/join#code=${encodeURIComponent(code)}`
}
