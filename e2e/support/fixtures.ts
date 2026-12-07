import { test as base, expect, type Page } from '@playwright/test'
import { fakeAuth0 } from './auth'
import { FakeBackend } from './backend'

type Fixtures = {
  backend: FakeBackend
  /** A page with the API, SSE and Auth0 faked, not yet signed in. */
  app: Page
  /** Same, and already signed in as the Lead through the fake Auth0 round trip. */
  leadApp: Page
}

export const test = base.extend<Fixtures>({
  backend: async ({ page }, provide) => {
    const backend = new FakeBackend(page)
    await backend.install()
    await provide(backend)
  },
  app: async ({ page, backend }, provide) => {
    void backend
    await fakeAuth0(page)
    await provide(page)
  },
  leadApp: async ({ app }, provide) => {
    await app.goto('/signin')
    await app.getByRole('button', { name: /google/i }).click()
    await app.waitForURL('**/lead')
    await provide(app)
  },
})

export { expect }
