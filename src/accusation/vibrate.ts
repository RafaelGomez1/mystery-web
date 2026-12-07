/** A short buzz on phones that support it; silently nothing elsewhere. Never audio: the room has one sound source. */
export function vibrate(kind: 'wrong' | 'solved'): void {
  try {
    navigator.vibrate?.(kind === 'solved' ? [120, 60, 120, 60, 320] : [200])
  } catch {
    /* vibration is a nicety */
  }
}
