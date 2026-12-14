/** LG webOS and Samsung Tizen report Back only as a key code. */
const TV_BACK_CODES = new Set([461, 10009])
/** Arrow names older TV browsers still use. */
const LEGACY_NAMES = new Set(['Left', 'Up', 'Right', 'Down'])
const ARROW_CODES: Record<number, string> = { 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' }

/**
 * The standard name of a remote key that a TV reports its own way, or undefined when the event already says what
 * it is. TVs agree on key codes far more than on `event.key`, which can be empty or "Unidentified".
 */
export function standardKey({ key, keyCode }: Pick<KeyboardEvent, 'key' | 'keyCode'>): string | undefined {
  if (key === 'GoBack' || key === 'BrowserBack' || TV_BACK_CODES.has(keyCode)) return 'Escape'
  if (key && key !== 'Unidentified' && !LEGACY_NAMES.has(key)) return undefined
  if (ARROW_CODES[keyCode]) return ARROW_CODES[keyCode]
  // The number row, then the number pad.
  if (keyCode >= 48 && keyCode <= 57) return String(keyCode - 48)
  if (keyCode >= 96 && keyCode <= 105) return String(keyCode - 96)
  return undefined
}
