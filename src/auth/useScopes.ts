import { useQuery } from '@tanstack/react-query'
import { config } from '../config'
import { useLeadAuth } from './useLeadAuth'

/** Reads the `permissions` claim of the access token. A UI hint only: the API still enforces scopes. */
export function permissionsOf(token: string): string[] {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '='))) as { permissions?: unknown }
    return Array.isArray(json.permissions) ? json.permissions.filter((p): p is string => typeof p === 'string') : []
  } catch {
    return []
  }
}

export function useScopes() {
  const { getTokens, userKey } = useLeadAuth()
  const scopes = useQuery({
    queryKey: ['scopes', userKey],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => new Set(permissionsOf((await getTokens()).accessToken)),
  })
  // While unknown, assume allowed: the API answers 403 with a clear message if not.
  const can = (scope: string) => config.previewMock || !scopes.data || scopes.data.has(scope)
  return { can }
}
