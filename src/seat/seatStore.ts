/**
 * The seat is who this browser is in an investigation. The cookie is HttpOnly, so the UI keeps
 * what the register response said. The display code is a secret: it lives in sessionStorage only.
 */
export type Seat = {
  investigationId: string
  memberId: string
  role: 'LEAD' | 'DISPLAY' | 'DETECTIVE'
  /** The name the server gave a detective. Only a detective has one. */
  name?: string
}

const SEATS_KEY = 'mystery.seats'
const CODE_KEY = 'mystery.displayCodes'

type SeatMap = Record<string, Seat>

function read<T>(storage: Storage, key: string): Record<string, T> {
  try {
    return JSON.parse(storage.getItem(key) ?? '{}') as Record<string, T>
  } catch {
    return {}
  }
}

export const seatStore = {
  get: (investigationId: string): Seat | undefined => read<Seat>(localStorage, SEATS_KEY)[investigationId],
  save(seat: Seat, displayCode?: string) {
    const seats: SeatMap = read<Seat>(localStorage, SEATS_KEY)
    seats[seat.investigationId] = seat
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
  remove(investigationId: string) {
    const seats = read<Seat>(localStorage, SEATS_KEY)
    delete seats[investigationId]
    localStorage.setItem(SEATS_KEY, JSON.stringify(seats))
    const codes = read<string>(sessionStorage, CODE_KEY)
    delete codes[investigationId]
    sessionStorage.setItem(CODE_KEY, JSON.stringify(codes))
  },
  clear() {
    localStorage.removeItem(SEATS_KEY)
    sessionStorage.removeItem(CODE_KEY)
  },
}
