/** Single place for product name and environment configuration. */
export const APP_NAME = 'Kulprits'

const env = import.meta.env

/**
 * Sample data and a fake session, no backend or Auth0. Ignored in production builds: build the preview
 * bundle with `vite build --mode preview` (or use `npm run dev`).
 */
const previewMock = env.VITE_PREVIEW_MOCK === 'true' && env.MODE !== 'production'

export const config = {
  auth0Domain: (env.VITE_AUTH0_DOMAIN as string | undefined) ?? '',
  auth0ClientId: (env.VITE_AUTH0_CLIENT_ID as string | undefined) ?? '',
  auth0Audience: (env.VITE_AUTH0_AUDIENCE as string | undefined) ?? '',
  apiBaseUrl: (env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8080',
  previewMock,
  publicAppUrl:
    (env.VITE_PUBLIC_APP_URL as string | undefined) ??
    (typeof window === 'undefined' ? '' : window.location.origin),
}

export const authConfigured =
  previewMock || Boolean(config.auth0Domain && config.auth0ClientId && config.auth0Audience)

// Setup detail for developers only: never shown in the UI and stripped from production builds.
if (import.meta.env.DEV && !authConfigured) {
  console.warn('[auth] Sign-in is not configured. See .env.example and restart the dev server.')
}

/** Media URLs are signed for 4 hours: read them again before that. */
export const SIGNED_URL_REFRESH_MS = 3 * 60 * 60 * 1000
