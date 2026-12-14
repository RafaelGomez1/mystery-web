import { useEffect, useState } from 'react'
import '../styles/keyprobe.css'

const KEPT = 8

/**
 * A readout for finding out what a TV's remote really sends: open any page with `?keys`. It only reports: nothing
 * on it can be focused or clicked, and it shows no codes typed elsewhere beyond the keys themselves.
 */
export default function KeyProbe() {
  const [lines, setLines] = useState<{ id: number; text: string }[]>([])
  useEffect(() => {
    let count = 0
    const add = (text: string) => {
      const id = ++count
      setLines((current) => [{ id, text }, ...current].slice(0, KEPT))
    }
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement
      const where = at ? `${at.tagName.toLowerCase()} ${(at.getAttribute('aria-label') ?? at.textContent ?? '').trim().slice(0, 24)}` : '-'
      add(`${e.type} key=${e.key} keyCode=${e.keyCode} en ${where}`)
    }
    const onError = (e: ErrorEvent) => add(`error ${e.message}`)
    // Capture, and before the app's own listeners: the event as the TV sent it.
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    window.addEventListener('error', onError)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
      window.removeEventListener('error', onError)
    }
  }, [])

  return (
    <aside className="keyprobe">
      <p>
        versión {__COMMIT__} · {window.innerWidth}×{window.innerHeight}
      </p>
      <p>{navigator.userAgent}</p>
      {lines.length === 0 ? <p>Pulse las teclas del mando.</p> : null}
      {lines.map((line) => (
        <p key={line.id}>{line.text}</p>
      ))}
    </aside>
  )
}
