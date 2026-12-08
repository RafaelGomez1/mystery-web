import { useEffect } from 'react'

/**
 * The wall is read across a room in the evening: it scales its root type fluidly from laptop to TV
 * (`:root.is-wall`, see tokens.css). The theme itself is the global dark noir one.
 */
export function useWallRoot() {
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('is-wall')
    return () => root.classList.remove('is-wall')
  }, [])
}
