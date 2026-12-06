import { useEffect } from 'react'

/**
 * The wall is read across a room in the evening: it always uses the night desk (never the light theme a
 * TV browser might report) and scales its root type fluidly from laptop to TV (see tokens.css).
 */
export function useWallRoot() {
  useEffect(() => {
    const root = document.documentElement
    const theme = root.getAttribute('data-theme')
    root.setAttribute('data-theme', 'dark')
    root.classList.add('is-wall')
    return () => {
      root.classList.remove('is-wall')
      if (theme === null) root.removeAttribute('data-theme')
      else root.setAttribute('data-theme', theme)
    }
  }, [])
}
