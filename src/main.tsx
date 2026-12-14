import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/caveat/600.css'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import '@fontsource/league-gothic/400.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/700.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/pages.css'
import './styles/lead.css'
import './i18n'
import App from './App.tsx'
import { preloadAuth } from './pages/leadPages'

document.documentElement.lang = 'es'

// Preview only: lets a browser session drive the simulated stream (see src/preview/console.ts).
if (import.meta.env.VITE_PREVIEW_MOCK === 'true' && import.meta.env.MODE !== 'production') void import('./preview/console')

const root = createRoot(document.getElementById('root')!)
// A failed preload is left to the route, which tries again.
void preloadAuth(window.location.pathname)
  .catch(() => undefined)
  .then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
