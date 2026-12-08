/**
 * A seat is who this browser is in an investigation, per role: one browser can hold the Lead, the
 * Display and a Detective seat of the same investigation at once. The cookie is HttpOnly, so the UI keeps
 * what the register response said. The display code is a secret: it lives in sessionStorage only.
 */
export type Seat = {
  investigationId: string
  memberId: string
  role: 'LEAD' | 'DISPLAY' | 'DETECTIVE'
  /** The name the server gave a detective. Only a detective has one. */
  name?: string
}

// v2: seats are keyed by investigation and role. Seats stored under the old key are ignored.
const SEATS_KEY = 'mystery.seats.v2'
const CODE_KEY = 'mystery.displayCodes'

export type SeatRole = Seat['role']

type SeatMap = Record<string, Seat>

const seatKey = (investigationId: string, role: SeatRole) => `${investigationId}:${role}`

function read<T>(storage: Storage, key: string): Record<string, T> {
  try {
    return JSON.parse(storage.getItem(key) ?? '{}') as Record<string, T>
  } catch {
    return {}
  }
}

export const seatStore = {
  get: (investigationId: string, role: SeatRole): Seat | undefined =>
    read<Seat>(localStorage, SEATS_KEY)[seatKey(investigationId, role)],
  save(seat: Seat, displayCode?: string) {
    const seats: SeatMap = read<Seat>(localStorage, SEATS_KEY)
    seats[seatKey(seat.investigationId, seat.role)] = seat
    localStorage.setItem(SEATS_KEY, JSON.stringify(seats))
    if (displayCode) {
      const codes = read<string>(sessionStorage, CODE_KEY)
      codes[seat.investigationId] = displayCode
      sessionStorage.setItem(CODE_KEY, JSON.stringify(codes))
    }
  },
  /** The most recently saved seat of a role: lets /join take a returning detective back in without registering again. */
  findByRole: (role: Seat['role']): Seat | undefined =>
    Object.values(read<Seat>(localStorage, SEATS_KEY)).filter((s) => s.role === role).at(-1),
  displayCode: (investigationId: string): string | undefined =>
    read<string>(sessionStorage, CODE_KEY)[investigationId],
  /** Drops one role's seat only; the display code goes with the Lead's seat, the one that holds it. */
  remove(investigationId: string, role: SeatRole) {
    const seats = read<Seat>(localStorage, SEATS_KEY)
    delete seats[seatKey(investigationId, role)]
    localStorage.setItem(SEATS_KEY, JSON.stringify(seats))
    if (role !== 'LEAD') return
    const codes = read<string>(sessionStorage, CODE_KEY)
    delete codes[investigationId]
    sessionStorage.setItem(CODE_KEY, JSON.stringify(codes))
  },
  clear() {
    localStorage.removeItem(SEATS_KEY)
    sessionStorage.removeItem(CODE_KEY)
  },
}
