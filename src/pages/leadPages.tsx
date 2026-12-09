import { lazy, type ComponentType } from 'react'

type PageModule = { default: ComponentType }
type Loader = (() => Promise<PageModule>) & { loaded?: ComponentType }

/** One shared download per page; a failed one is forgotten so the next attempt (a retry, the route) fetches again. */
export function shared(load: () => Promise<PageModule>): Loader {
  let pending: Promise<PageModule> | undefined
  const get: Loader = () =>
    (pending ??= load().then(
      (mod) => {
        get.loaded = mod.default
        return mod
      },
      (error: unknown) => {
        pending = undefined
        throw error
      },
    ))
  return get
}

/**
 * A route for a split page. `lazy()` always suspends on its first render, even when the code is already here, and the
 * fallback then stays up for React's minimum; so once the page is loaded (the session gate preloads it) render it
 * directly, and keep `lazy()` only for a page that has not been loaded yet.
 */
export function pageRoute(get: Loader) {
  const Lazy = lazy(get)
  return function PageRoute() {
    const Page = get.loaded ?? Lazy
    return <Page />
  }
}

/** The Lead pages are split out of the main bundle; App's routes and the session gate's preload share one download. */
export const loadCaseList = shared(() => import('./CaseList'))
export const loadDesk = shared(() => import('./Desk'))

/** The page module a Lead path renders: the case list on `/lead`, the desk on `/lead/:investigationId`. */
export function loadLeadPage(pathname: string) {
  return pathname.replace(/\/+$/, '') === '/lead' ? loadCaseList() : loadDesk()
}
