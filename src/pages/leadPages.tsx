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
export const loadCatalogue = shared(() => import('./Catalogue'))
export const loadCatalogueCase = shared(() => import('./CatalogueCase'))

/** The sign-in side of the app, Auth0 included: its own chunk, which the anonymous screens never fetch. */
export const loadAuthLayout = shared(() => import('../auth/AuthLayout'))
export const loadSignIn = shared(() => import('./SignIn'))
export const loadCallback = shared(() => import('./Callback'))
export const loadSession = shared(() => import('../auth/Session').then((m) => ({ default: m.Session })))

/** Fetched before the first render of a sign-in or Lead URL, so it opens without a loading screen of its own. */
export function preloadAuth(pathname: string) {
  if (/^\/(display|detective|join)(\/|$)/.test(pathname)) return Promise.resolve()
  return Promise.all([loadAuthLayout(), loadSignIn(), loadCallback(), loadSession()])
}

/**
 * The page module a Lead path renders: the case list on `/lead`, the catalogue on `/lead/catalogo`, a case page on
 * `/lead/catalogo/:catalogueCaseId` and the desk on `/lead/:investigationId`.
 */
export function loadLeadPage(pathname: string) {
  const path = pathname.replace(/\/+$/, '')
  if (path === '/lead') return loadCaseList()
  if (path === '/lead/catalogo') return loadCatalogue()
  if (path.startsWith('/lead/catalogo/')) return loadCatalogueCase()
  return loadDesk()
}
