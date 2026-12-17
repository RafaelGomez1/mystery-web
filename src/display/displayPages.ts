import { pageRoute, shared } from '../pages/leadPages'

/** The wall's code, asked for while the display code is typed. Apart from its queries: the router loads this file. */
export const loadDisplayLive = shared(() => import('./DisplayLive'))
export const DisplayLiveRoute = pageRoute(loadDisplayLive)
