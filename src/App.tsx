import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { LeadLayout } from './components/LeadLayout'
import { StatusPanel } from './components/StatusPanel'
import i18n from './i18n'
import {
  loadAuthLayout,
  loadCallback,
  loadCaseList,
  loadCatalogue,
  loadCatalogueCase,
  loadDesk,
  loadSession,
  loadSignIn,
  pageRoute,
} from './pages/leadPages'
import NotFound from './pages/NotFound'

// The Lead tree is lazy so a future detective never downloads it. The session gate preloads the page it opens.
const AuthLayout = pageRoute(loadAuthLayout)
const SignIn = pageRoute(loadSignIn)
const Callback = pageRoute(loadCallback)
const Session = pageRoute(loadSession)
const CaseList = pageRoute(loadCaseList)
const Desk = pageRoute(loadDesk)
const Catalogue = pageRoute(loadCatalogue)
const CatalogueCase = pageRoute(loadCatalogueCase)
// Display tree: anonymous seat, lazy so the Lead and a future detective never download it.
const DisplayJoin = lazy(() => import('./display/DisplayJoin'))
const DisplayLive = lazy(() => import('./display/DisplayLive'))
// Detective tree: anonymous seat on a phone, lazy for the same reason.
const DetectiveJoin = lazy(() => import('./detective/DetectiveJoin'))
const DetectiveLive = lazy(() => import('./detective/DetectiveLive'))
// Admin catalogue workshop: dev builds only. `import.meta.env.DEV` is a build-time constant, so a production
// bundle drops both this line and the route below.
const AdminCatalogue = import.meta.env.DEV ? lazy(() => import('./admin/AdminCatalogue')) : null
// `?keys` on any address shows what a TV's remote sends. Read once, so it survives the way into the wall.
const KeyProbe = lazy(() => import('./display/KeyProbe'))
// `?perf` shows how well it moves (docs/plan-display-tv-performance.md), read once too.
const PerfProbe = lazy(() => import('./display/PerfProbe'))
const asked = (name: string) => new URLSearchParams(window.location.search).has(name)

/** What a route is opening, for its loading title. */
function opening(pathname: string) {
  const path = pathname.replace(/\/+$/, '')
  if (path === '/join' || path.startsWith('/detective')) return 'detective'
  if (path.startsWith('/display')) return 'display'
  if (path.startsWith('/lead/catalogo')) return 'lead'
  if (path.startsWith('/lead/')) return 'desk'
  return 'lead'
}

/** Shown while a lazy route loads: the fingerprint loader. Only the Lead gets the desk stripes and lamp behind it. */
function RouteFallback() {
  const { pathname } = useLocation()
  const what = opening(pathname)
  return <StatusPanel lead={what !== 'detective'} tone="loading" title={i18n.t(`routeLoading.${what}`)} />
}

const queryClient = new QueryClient({
  // One retry, not the default three: a failing request must not add exponential backoff to the wait.
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
})

export default function App() {
  const [keys] = useState(() => asked('keys'))
  const [perf] = useState(() => asked('perf'))
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        {perf ? (
          <Suspense fallback={null}>
            <PerfProbe />
          </Suspense>
        ) : null}
        {keys ? (
          <Suspense fallback={null}>
            <KeyProbe />
          </Suspense>
        ) : null}
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Navigate to="/signin" replace />} />
            <Route path="/join" element={<DetectiveJoin />} />
            <Route path="/detective/:investigationId" element={<DetectiveLive />} />
            <Route path="/display/join" element={<DisplayJoin />} />
            <Route path="/display/:investigationId" element={<DisplayLive />} />
            <Route element={<AuthLayout />}>
              <Route path="/signin" element={<SignIn />} />
              <Route path="/callback" element={<Callback />} />
              <Route path="/lead" element={<Session />}>
                <Route element={<LeadLayout />}>
                  <Route index element={<CaseList />} />
                  <Route path="catalogo" element={<Catalogue />} />
                  <Route path="catalogo/:catalogueCaseId" element={<CatalogueCase />} />
                  <Route path=":investigationId" element={<Desk />} />
                </Route>
              </Route>
            </Route>
            {AdminCatalogue ? <Route path="/admin/catalogue" element={<AdminCatalogue />} /> : null}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </QueryClientProvider>
    </BrowserRouter>
  )
}
