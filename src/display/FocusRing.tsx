import { useEffect, useState, type CSSProperties, type RefObject } from 'react'
import type { IslandPlacement } from './deskLayout'

/**
 * The yellow ring around the focused polaroid. It is one thing that moves, on a layer of its own, and the polaroid
 * itself does not change: drawn as the polaroid's own outline, every arrow made a TV redraw the board around it.
 */
export function FocusRing({ board, spots }: { board: RefObject<HTMLElement | null>; spots: readonly IslandPlacement[] }) {
  const [ring, setRing] = useState<{ id?: string; on: boolean }>({ on: false })
  useEffect(() => {
    const el = board.current
    if (!el) return
    const onFocus = (event: FocusEvent) => {
      const card = (event.target as Element).closest<HTMLElement>('.dk-polaroid')
      if (card?.matches(':focus-visible')) setRing({ id: card.dataset.id, on: true })
    }
    const onBlur = () => setRing((old) => (old.on ? { ...old, on: false } : old))
    el.addEventListener('focusin', onFocus)
    el.addEventListener('focusout', onBlur)
    return () => {
      el.removeEventListener('focusin', onFocus)
      el.removeEventListener('focusout', onBlur)
    }
  }, [board])

  // Always there, even unseen: a layer that comes and goes would have the board drawn again too.
  const at = spots.find((s) => s.id === ring.id)
  const style = at && { width: `${at.pw}rem`, transform: `translate(${at.x}rem, ${at.y}rem) translate(-50%, -50%) rotate(${at.tilt}deg)` }
  return <span className={`dk-ring${ring.on && at ? ' is-on' : ''}`} style={style as CSSProperties | undefined} aria-hidden="true" />
}
