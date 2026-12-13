export type LogEntry = { id: number; at: string; method: string; path: string; status: number; ok: boolean; detail: string }

/** Error with the HTTP status (0 when the request never got an answer) and the stable `code` of the API body. */
export class AdminApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string) {
    super(code)
    this.name = 'AdminApiError'
    this.status = status
    this.code = code
  }
}

export type AdminClient = { baseUrl: string; token: string; log: (entry: Omit<LogEntry, 'id' | 'at'>) => void }
export type CatalogueSummary = { id: string; caseReference: string; title: string; price: { amountMinor: number; currency: string } }
export type CatalogueCreated = { id: string; caseReference: string }

let sequence = 0
export const nextLogId = () => ++sequence

/** `http` or `https` origin without a trailing slash, or null when the text is not such a URL. */
export function normalizeBaseUrl(text: string): string | null {
  try {
    const url = new URL(text.trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

export function isLocalUrl(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost')
  } catch {
    return false
  }
}

type Options = { body?: unknown; form?: FormData; auth?: boolean }

async function call<T>(client: AdminClient, method: string, path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.auth) headers.Authorization = `Bearer ${client.token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch(`${client.baseUrl}${path}`, {
      method,
      headers,
      body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    })
  } catch {
    client.log({ method, path, status: 0, ok: false, detail: 'No answer: the server is down, or it does not allow this origin (CORS).' })
    throw new AdminApiError(0, 'NETWORK')
  }
  const text = await response.text()
  client.log({ method, path, status: response.status, ok: response.ok, detail: text.slice(0, 400) })
  if (!response.ok) {
    let code = 'UNKNOWN'
    try {
      code = (JSON.parse(text) as { code?: string }).code ?? code
    } catch {
      // not a JSON error body
    }
    throw new AdminApiError(response.status, code)
  }
  return (text ? JSON.parse(text) : undefined) as T
}

const documentQuery = (kind: string, targetId?: string) => {
  const params = new URLSearchParams({ kind })
  if (targetId) params.set('targetId', targetId)
  return params.toString()
}

export const adminApi = {
  list: (client: AdminClient) => call<CatalogueSummary[]>(client, 'GET', '/v1/api/catalogue/cases', { auth: true }),
  create: (client: AdminClient, body: unknown) => call<CatalogueCreated>(client, 'POST', '/v1/api/catalogue/cases', { auth: true, body }),
  publish: (client: AdminClient, id: string) => call<void>(client, 'POST', `/v1/api/catalogue/cases/${id}/publish`, { auth: true }),
  remove: (client: AdminClient, id: string) => call<void>(client, 'DELETE', `/v1/api/catalogue/cases/${id}`, { auth: true }),
  storeDocument: (client: AdminClient, id: string, kind: string, targetId: string | undefined, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return call<void>(client, 'POST', `/v1/api/catalogue/cases/${id}/documents?${documentQuery(kind, targetId)}`, { form })
  },
  deleteDocument: (client: AdminClient, id: string, kind: string, targetId?: string) =>
    call<void>(client, 'DELETE', `/v1/api/catalogue/cases/${id}/documents?${documentQuery(kind, targetId)}`),
}

/** Any HTTP answer, even a 401, means the server is reachable. A thrown request means down or blocked by CORS. */
export async function ping(baseUrl: string): Promise<boolean> {
  try {
    await fetch(`${baseUrl}/v1/api/catalogue/cases`)
    return true
  } catch {
    return false
  }
}

/** The token as the server needs it: pasted text often carries a `Bearer ` prefix or JSON quotes, which the
 * scope hint still decodes but the server rejects. */
export function cleanTokenText(text: string): string {
  return text
    .trim()
    .replace(/^(["'])(.*)\1$/s, '$2')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .trim()
}

function tokenPayload(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const json: unknown = JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')))
    return typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** The scopes in the access token's `permissions` claim, for a hint only. */
export function tokenScopes(token: string): string[] {
  const permissions = tokenPayload(token)?.permissions
  return Array.isArray(permissions) ? permissions.filter((p): p is string => typeof p === 'string') : []
}

/** When the access token stops being accepted (its `exp` claim, in ms), or null when it does not say. */
export function tokenExpiry(token: string): number | null {
  const exp = tokenPayload(token)?.exp
  return typeof exp === 'number' ? exp * 1000 : null
}

export const apiErrorMessage = (error: unknown): string => {
  if (!(error instanceof AdminApiError)) return 'Something went wrong.'
  if (error.status === 0) return 'The server did not answer. Check the URL, that it is running, and that it allows this origin (CORS).'
  if (error.status === 401) return 'The access token is missing, expired or not accepted.'
  if (error.status === 403) return 'The access token does not carry the scope this needs.'
  return `${error.status} ${error.code}`
}
