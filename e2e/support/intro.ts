import type { Page } from '@playwright/test'
import type { FakeBackend } from './backend'

export type IntroWorld = {
  phase: 'NOT_STARTED' | 'STARTED' | 'GONE'
  /** What the intro read answers: absent while STARTED means the film was removed. */
  url?: string
  /** Times the Display told the API the film ended. */
  finished: number
}

/**
 * The opening scene for the Display: the state read says the investigation is on the intro, `GET .../intro` answers
 * from `world`, and `POST .../intro/finish` is counted. Set `world.phase = 'GONE'` and emit `stage.unlocked` to move to
 * stage 1 (the fake backend's own state).
 */
export async function installIntro(page: Page, backend: FakeBackend, start: Partial<IntroWorld> = {}) {
  const world: IntroWorld = { phase: 'NOT_STARTED', finished: 0, ...start }
  await page.route(/\/v1\/api\/investigations\/[^/?]+\?seat=display$/, (route) => {
    if (world.phase === 'GONE') return route.fallback()
    const state = backend.state()
    const currentStage = { kind: 'INTRO', id: 's0', title: 'El último tren a Chamartín', phase: world.phase }
    return route.fulfill({ json: { ...state, currentStage } })
  })
  await page.route(/\/v1\/api\/investigations\/[^/]+\/intro\/finish\?/, (route) => {
    world.finished++
    return route.fulfill({ status: 204 })
  })
  await page.route(/\/v1\/api\/investigations\/[^/]+\/intro\?/, (route) =>
    route.fulfill({ json: world.phase === 'STARTED' ? { phase: 'STARTED', ...(world.url ? { url: world.url } : {}) } : { phase: world.phase === 'GONE' ? 'FINISHED' : 'NOT_STARTED' } }),
  )
  return world
}

/**
 * The browser tests do not depend on the codecs of the test browser: `play()` is answered as the case needs, and a
 * film that cannot be decoded does not raise `error` (that path is covered by the unit tests).
 */
export async function stubFilm(page: Page, play: 'allow' | 'refuse') {
  await page.addInitScript((mode) => {
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      const w = window as unknown as { __plays?: number }
      w.__plays = (w.__plays ?? 0) + 1
      if (mode === 'refuse' && w.__plays === 1) return Promise.reject(new DOMException('blocked', 'NotAllowedError'))
      return Promise.resolve()
    }
    window.addEventListener('error', (e) => e.target instanceof HTMLMediaElement && e.stopImmediatePropagation(), true)
  }, play)
}

export const playsCalled = (page: Page) => page.evaluate(() => (window as unknown as { __plays?: number }).__plays ?? 0)
