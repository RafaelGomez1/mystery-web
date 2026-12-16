import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { server } from '../test/server'
import AdminCatalogue from './AdminCatalogue'
import { sampleCase } from './caseModel'

const LOCAL = 'http://localhost:8080'
const LIVE_ID = '11111111-1111-4111-8111-111111111111'
const calls: string[] = []

type Stored = { id: string; caseReference: string; title: string; price: { amountMinor: number; currency: string }; live: boolean }

function backend(initial: Stored[] = [], base = LOCAL) {
  const cases = new Map(initial.map((item) => [item.id, item]))
  server.use(
    http.get(`${base}/v1/api/catalogue/cases`, ({ request }) => {
      if (!request.headers.get('Authorization')) return HttpResponse.json({ code: 'UNAUTHORIZED' }, { status: 401 })
      return HttpResponse.json([...cases.values()].filter((item) => item.live).map((item) => ({ id: item.id, caseReference: item.caseReference, title: item.title, price: item.price })))
    }),
    http.post(`${base}/v1/api/catalogue/cases`, async ({ request }) => {
      const body = (await request.json()) as { title: string; price: Stored['price'] }
      const id = `22222222-2222-4222-8222-22222222222${cases.size}`
      cases.set(id, { id, caseReference: 'NEWREF01', title: body.title, price: body.price, live: false })
      calls.push('create')
      return HttpResponse.json({ id, caseReference: 'NEWREF01' }, { status: 201 })
    }),
    http.post(`${base}/v1/api/catalogue/cases/:id/publish`, ({ params }) => {
      const item = cases.get(String(params.id))
      if (item) item.live = true
      calls.push('publish')
      return new HttpResponse(null, { status: 204 })
    }),
    http.delete(`${base}/v1/api/catalogue/cases/:id`, ({ params }) => {
      cases.delete(String(params.id))
      calls.push('delete')
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${base}/v1/api/catalogue/cases/:id/documents`, ({ request }) => (calls.push(`upload ${new URL(request.url).search}`), new HttpResponse(null, { status: 204 }))),
    http.delete(`${base}/v1/api/catalogue/cases/:id/documents`, ({ request }) => (calls.push(`remove ${new URL(request.url).search}`), new HttpResponse(null, { status: 204 }))),
  )
}

const live = (id: string, title: string, ref: string): Stored => ({ id, caseReference: ref, title, price: { amountMinor: 1699, currency: 'EUR' }, live: true })

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AdminCatalogue />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const token = () => screen.getByLabelText(/access token/i)
const withToken = async (user: ReturnType<typeof userEvent.setup>) => user.type(token(), 'secret-token')

beforeEach(() => {
  calls.length = 0
  localStorage.clear()
  // The Local target is probed with an unauthenticated GET; the default handler of the test server answers it.
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() })
})

describe('AdminCatalogue', () => {
  it('starts on a new case, asks for a token, and lists the live catalogue once it has one', async () => {
    backend([live(LIVE_ID, 'The Midnight Express', 'B3TN8W4D'), live('33333333-3333-4333-8333-333333333333', 'Poison at the Vineyard', 'R9ZC5H2J')])
    const user = mount()
    expect(screen.getByRole('heading', { name: 'New case' })).toBeInTheDocument()
    expect(screen.getByText(/Add an access token to load the live catalogue/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeDisabled()
    expect(await screen.findByText('Connected')).toBeInTheDocument()

    await withToken(user)
    expect(await screen.findByText('The Midnight Express')).toBeInTheDocument()
    expect(screen.getByText('2 cases')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeEnabled()
  })

  it('searches by title, reference and id, filters by status and says when nothing matches', async () => {
    backend([live(LIVE_ID, 'The Midnight Express', 'B3TN8W4D'), live('33333333-3333-4333-8333-333333333333', 'Poison at the Vineyard', 'R9ZC5H2J')])
    const user = mount()
    await withToken(user)
    await screen.findByText('The Midnight Express')
    const search = screen.getByRole('searchbox', { name: 'Search cases' })

    await user.type(search, 'vineyard')
    expect(screen.queryByText('The Midnight Express')).not.toBeInTheDocument()
    expect(screen.getByText('1 case')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'b3tn')
    expect(screen.getByText('The Midnight Express')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, LIVE_ID.slice(0, 8))
    expect(screen.getByText('The Midnight Express')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'zzz')
    expect(screen.getByText('No match')).toBeInTheDocument()

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'draft' }))
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'live' }))
    expect(screen.getByText('2 cases')).toBeInTheDocument()
  })

  it('shows why the list failed', async () => {
    server.use(http.get(`${LOCAL}/v1/api/catalogue/cases`, ({ request }) => (request.headers.get('Authorization') ? HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 }) : new HttpResponse(null, { status: 401 }))))
    const user = mount()
    await withToken(user)
    expect(await screen.findByText(/does not carry the scope/)).toBeInTheDocument()
  })

  it('creates a draft, remembers it, publishes it and logs every call', async () => {
    backend()
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText('Draft created.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Murder at Blackwood Manor' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('admin.drafts') ?? '{}')[LOCAL][0]).toMatchObject({ caseReference: 'NEWREF01', status: 'draft' })

    await user.click(screen.getByRole('button', { name: 'Publish' }))
    const dialog = screen.getByRole('dialog', { name: 'Publish this case?' })
    expect(within(dialog).getByText('localhost:8080')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Published: the case is live.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument())
    expect(calls).toEqual(['create', 'publish'])
  })

  it('deletes only after the title is typed', async () => {
    backend()
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    await screen.findByText('Draft created.')

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete this case?' })
    const confirm = within(dialog).getByRole('button', { name: 'Delete case' })
    expect(confirm).toBeDisabled()
    await user.type(within(dialog).getByLabelText('Type the title to confirm'), 'Murder at Blackwood Manor')
    await user.click(confirm)
    await waitFor(() => expect(calls).toContain('delete'))
    expect(await screen.findByRole('heading', { name: 'New case' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('admin.drafts') ?? '{}')[LOCAL]).toEqual([])
  })

  it('reports a failed action and lets it be dismissed', async () => {
    backend()
    server.use(http.post(`${LOCAL}/v1/api/catalogue/cases`, () => HttpResponse.json({ code: 'INVALID_PRICE' }, { status: 400 })))
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText('400 INVALID_PRICE')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('400 INVALID_PRICE')).not.toBeInTheDocument()
  })

  it('blocks a case the API would refuse and says why', async () => {
    backend()
    const user = mount()
    await withToken(user)
    await user.clear(screen.getByLabelText('Title'))
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeDisabled()
    expect(screen.getByText(/1 problem before it can be created/)).toBeInTheDocument()
    expect(screen.getByText('The title is empty.')).toBeInTheDocument()
  })

  it('flags the questions without a walkthrough, and still creates the case', async () => {
    backend()
    const user = mount()
    await withToken(user)
    const flag = screen.getByRole('status', { name: 'Missing walkthroughs' })
    expect(flag).toBeEmptyDOMElement()
    expect(screen.queryByText('No walkthrough')).not.toBeInTheDocument()

    const how = screen.getByLabelText('Stage 1 walkthrough (optional)')
    await user.clear(how)
    expect(flag).toHaveTextContent('No walkthrough: stage 1')
    expect(screen.getByText('No walkthrough')).toBeInTheDocument()
    expect(how).toHaveAccessibleDescription('Without it, the Display shows only the answer.')
    await user.click(screen.getByRole('button', { name: 'Add stage' }))
    expect(flag).toHaveTextContent(/No walkthrough: stages 1, \d/)

    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(flag).toBeEmptyDOMElement()
    await user.clear(screen.getByLabelText('Stage 1 walkthrough (optional)'))
    await user.click(screen.getByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText('Draft created.')).toBeInTheDocument()
    // A saved case keeps the chip on its stage.
    expect(screen.getByText('No walkthrough')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Missing walkthroughs' })).not.toBeInTheDocument()
  })

  it('edits through the form: price, stages, hints, evidence, characters and phone events', async () => {
    backend()
    const user = mount()
    const price = screen.getByLabelText('Price')
    await user.clear(price)
    await user.type(price, '2500')
    expect(screen.getByText('Minor units: 2500 = 25.00 EUR')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Currency'))
    await user.type(screen.getByLabelText('Currency'), 'usd')
    expect(screen.getByText('Minor units: 2500 = 25.00 USD')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add hint to stage 1' }))
    expect(screen.getByLabelText('Stage 1 hint 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove stage 1 hint 3' }))
    expect(screen.queryByLabelText('Stage 1 hint 3')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add evidence to stage 1' }))
    await user.type(screen.getByLabelText('Stage 1 evidence 3'), 'Torn letter')
    await user.click(screen.getByRole('button', { name: 'Remove stage 1 evidence 3' }))

    await user.click(screen.getByRole('button', { name: 'Add character' }))
    await user.type(screen.getByLabelText('Character 6 name'), 'Zed')
    await user.click(screen.getByRole('button', { name: 'Remove character 6' }))
    expect(screen.queryByLabelText('Character 6 name')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add stage' }))
    expect(screen.getByText('Untitled stage')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove stage 3' }))
    expect(screen.queryByText('Untitled stage')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add phone event' }))
    expect(screen.getByText('Phone events').parentElement).toHaveTextContent('2')
    await user.click(screen.getByRole('button', { name: 'Remove event 2' }))
    expect(screen.getByText('Phone events').parentElement).toHaveTextContent('1')
  })

  it('switches a stage between question and culprit selection, and edits a phone event', async () => {
    backend()
    const user = mount()
    await user.selectOptions(screen.getByLabelText('Stage 1 challenge'), 'culpritSelection')
    expect(screen.getByLabelText('Stage 1 culprit')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Stage 1 walkthrough'), 'Because')
    await user.selectOptions(screen.getByLabelText('Stage 1 challenge'), 'question')
    await user.type(screen.getByLabelText('Stage 1 question'), '?')
    await user.type(screen.getByLabelText('Stage 1 solution'), '!')
    // Typing it and clearing it leaves no blank walkthrough behind.
    const how = screen.getByLabelText('Stage 1 walkthrough (optional)')
    await user.type(how, 'Step one')
    expect(how).toHaveValue('Step one')
    await user.clear(how)
    expect(how).toHaveValue('')

    await user.click(screen.getByText(/Message · Bob Harlow · text/))
    await user.selectOptions(screen.getByLabelText('Trigger'), 'hintRevealed')
    expect(screen.getByLabelText('Hint')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Trigger'), 'solutionRevealed')
    await user.selectOptions(screen.getByLabelText('Trigger'), 'stageUnlocked')
    await user.clear(screen.getByLabelText('Delay (s)'))
    await user.type(screen.getByLabelText('Delay (s)'), '12')
    await user.selectOptions(screen.getByLabelText('Sender'), 'unknown')
    await user.clear(screen.getByLabelText('Label shown'))
    await user.type(screen.getByLabelText('Label shown'), 'Blocked')
    await user.selectOptions(screen.getByLabelText('Content'), 'image')
    await user.type(screen.getByLabelText('Media key'), 'messages/a.jpg')
    await user.selectOptions(screen.getByLabelText('Content'), 'voiceNote')
    await user.selectOptions(screen.getByLabelText('Content'), 'text')
    await user.type(screen.getByLabelText('Text'), 'hello')
    await user.selectOptions(screen.getByLabelText('Action'), 'call')
    await user.type(screen.getByLabelText('Recording key'), 'calls/a.mp3')
    expect(screen.getByText(/Call · Blocked · call/)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Sender'), 'known')
    expect(screen.getByLabelText('Character')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Action'), 'message')
  })

  it('keeps the JSON tab and the form in step and refuses invalid JSON', async () => {
    backend()
    const user = mount()
    await user.click(screen.getByRole('tab', { name: 'json' }))
    const area = screen.getByLabelText('Request body of POST /v1/api/catalogue/cases')
    expect((area as HTMLTextAreaElement).value).toContain('"title": "Murder at Blackwood Manor"')

    await user.type(area, '{{')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Not valid yet/)
    await user.click(screen.getByRole('button', { name: 'Load sample' }))
    expect(screen.queryByText(/Not valid yet/)).not.toBeInTheDocument()

    const edited = { ...sampleCase(), title: 'From JSON' }
    await user.clear(area)
    await user.click(area)
    await user.paste(JSON.stringify(edited))
    await user.click(screen.getByRole('tab', { name: 'details' }))
    expect(screen.getByLabelText('Title')).toHaveValue('From JSON')
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.getByLabelText('Title')).toHaveValue('Murder at Blackwood Manor')
  })

  it('opens a live case read-only, with no body, and attaches a pasted body for its document targets', async () => {
    backend([live(LIVE_ID, 'The Midnight Express', 'B3TN8W4D')])
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: /The Midnight Express/ }))
    expect(screen.getByRole('heading', { name: 'The Midnight Express' })).toBeInTheDocument()
    expect(screen.getAllByText(/cannot return a stored case/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clone to editor' })).toBeDisabled()

    await user.click(screen.getByRole('tab', { name: 'documents' }))
    expect(screen.getByText(/only the cover is listed/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'json' }))
    const apply = screen.getByRole('button', { name: 'Use this body' })
    expect(apply).toBeDisabled()
    await user.click(screen.getByLabelText('Request body of POST /v1/api/catalogue/cases'))
    await user.paste(JSON.stringify(sampleCase()))
    await user.click(apply)

    expect(screen.getByLabelText('Title')).toBeDisabled()
    expect(screen.getByLabelText('Title')).toHaveValue('Murder at Blackwood Manor')
    await user.click(screen.getByRole('tab', { name: 'documents' }))
    expect(within(screen.getByRole('tabpanel', { name: 'documents' })).getAllByText('Ada Blackwood').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Clone to editor' }))
    expect(screen.getByRole('heading', { name: 'New case' })).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toBeEnabled()
  })

  it('tracks a draft by id', async () => {
    backend()
    const user = mount()
    const track = screen.getByLabelText('Track a draft by id')
    await user.type(track, 'nope')
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled()
    await user.clear(track)
    await user.type(track, LIVE_ID.toUpperCase())
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByRole('heading', { name: 'Tracked draft' })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('admin.drafts') ?? '{}')[LOCAL][0].id).toBe(LIVE_ID)
    expect(screen.getByRole('button', { name: /Tracked draft/ })).toHaveTextContent('no reference')
  })

  it('uploads and deletes documents, checking type and size first', async () => {
    backend()
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    await screen.findByText('Draft created.')
    await user.click(screen.getByRole('tab', { name: 'documents' }))

    const chooser = screen.getByLabelText('Choose file for Cover')
    await user.upload(chooser, new File(['x'], 'cover.png', { type: 'image/png' }))
    expect(screen.getByText(/cover\.png/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Upload Cover' }))
    expect(await screen.findByText('Stored this session')).toBeInTheDocument()
    expect(calls).toContain('upload ?kind=cover')

    await user.click(screen.getByRole('button', { name: 'Delete document of Cover' }))
    expect(await screen.findAllByText('Removed')).not.toHaveLength(0)
    expect(calls).toContain('remove ?kind=cover')

    const big = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 })
    await user.upload(chooser, big)
    expect(screen.getByText(/the limit is 10 MB/)).toBeInTheDocument()

    const sound = screen.getByLabelText(/Choose file for Message · Bob Harlow/)
    await user.upload(sound, new File(['x'], 'a.mp3', { type: 'audio/mpeg' }))
    expect(screen.getByLabelText(/Preview of Message/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Upload Message · Bob Harlow/ }))
    await waitFor(() => expect(calls.some((call) => call.startsWith('upload ?kind=phone&targetId='))).toBe(true))
  })

  it('refuses a wrong file type and tells a failed upload apart', async () => {
    backend()
    server.use(http.post(`${LOCAL}/v1/api/catalogue/cases/:id/documents`, () => HttpResponse.json({ code: 'TOO_LARGE' }, { status: 413 })))
    mount()
    const user = userEvent.setup({ applyAccept: false })
    await user.type(screen.getByLabelText('Track a draft by id'), LIVE_ID)
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await user.click(screen.getByRole('tab', { name: 'documents' }))

    const chooser = screen.getByLabelText('Choose file for Cover')
    await user.upload(chooser, new File(['x'], 'a.txt', { type: 'text/plain' }))
    expect(screen.getByText(/is not an image/)).toBeInTheDocument()
    await user.upload(chooser, new File(['x'], 'ok.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Upload Cover' }))
    expect(await screen.findByText('413 TOO_LARGE')).toBeInTheDocument()
  })

  it('asks the creation of a draft in a remote backend to be confirmed, with the host', async () => {
    const remote = 'https://api.example.com'
    backend([], remote)
    server.use(http.get(`${remote}/v1/api/catalogue/cases`, () => HttpResponse.json([])))
    localStorage.setItem('admin.target', JSON.stringify({ kind: 'custom', url: remote }))
    const user = mount()
    expect(screen.getAllByText('Prod').length).toBeGreaterThan(0)
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    const dialog = screen.getByRole('dialog', { name: 'Create on a remote backend?' })
    expect(within(dialog).getByText('api.example.com')).toBeInTheDocument()
    expect(calls).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Create draft' }))
    expect(await screen.findByText('Draft created.')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('admin.drafts') ?? '{}')[remote]).toHaveLength(1)

    await user.click(screen.getByRole('tab', { name: 'documents' }))
    await user.upload(screen.getByLabelText('Choose file for Cover'), new File(['x'], 'c.png', { type: 'image/png' }))
    await user.click(screen.getByRole('button', { name: 'Upload Cover' }))
    const upload = screen.getByRole('dialog', { name: 'Upload this document?' })
    await user.click(within(upload).getByRole('button', { name: 'Upload' }))
    await waitFor(() => expect(calls).toContain('upload ?kind=cover'))
    await user.click(screen.getByRole('button', { name: 'Delete document of Cover' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Delete this document?' })).getByRole('button', { name: 'Delete document' }))
    await waitFor(() => expect(calls).toContain('remove ?kind=cover'))
  })

  it('switches target, keeps drafts apart per backend and clears the log', async () => {
    backend()
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    await screen.findByText('Draft created.')
    expect(screen.getByRole('button', { name: /Murder at Blackwood Manor/ })).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Target'), 'prod')
    expect(screen.getByLabelText('API URL')).toHaveValue('')
    expect(screen.getByText(/No prod preset/)).toBeInTheDocument()
    expect(screen.getByText('Invalid URL')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Murder at Blackwood Manor/ })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('admin.target') ?? '{}')).toEqual({ kind: 'prod', url: '' })

    await user.type(screen.getByLabelText('API URL'), 'https://api.example.com/')
    await user.tab()
    expect(screen.getByLabelText('API URL')).toHaveValue('https://api.example.com')

    await user.selectOptions(screen.getByLabelText('Target'), 'local')
    expect(screen.getByLabelText('API URL')).toHaveValue(LOCAL)
    expect(await screen.findByRole('button', { name: /Murder at Blackwood Manor/ })).toBeInTheDocument()
    await user.type(screen.getByLabelText('API URL'), '/')
    await user.tab()
    expect(screen.getByLabelText('Target')).toHaveValue('custom')
  })

  it('shows and clears the token, and grades its scopes', async () => {
    backend()
    const user = mount()
    const payload = btoa(JSON.stringify({ permissions: ['catalogue:create'] }))
    await user.type(token(), `h.${payload}.s`)
    expect(screen.getByText('catalogue:create')).toBeInTheDocument()
    expect(screen.getByLabelText('granted')).toBeInTheDocument()
    expect(screen.getByLabelText('not in the token')).toBeInTheDocument()
    expect(token()).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show token' }))
    expect(token()).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Hide token' }))
    await user.click(screen.getByRole('button', { name: 'Clear token' }))
    expect(token()).toHaveValue('')
    expect(screen.getByText(/No token/)).toBeInTheDocument()
  })

  it('sends a pasted "Bearer …" token once and dates its expiry', async () => {
    const seen: (string | null)[] = []
    server.use(
      http.get(`${LOCAL}/v1/api/catalogue/cases`, ({ request }) => {
        seen.push(request.headers.get('Authorization'))
        return HttpResponse.json([])
      }),
    )
    const user = mount()
    const jwt = (claims: unknown) => `h.${btoa(JSON.stringify(claims))}.s`
    const later = jwt({ exp: Math.floor(Date.now() / 1000) + 3600 })
    await user.type(token(), `Bearer ${later}`)
    await waitFor(() => expect(seen.at(-1)).toBe(`Bearer ${later}`))
    expect(screen.getByText(/^Expires /)).toBeInTheDocument()
    await user.clear(token())
    await user.type(token(), jwt({ exp: 1 }))
    expect(screen.getByText(/^Expired /)).toBeInTheDocument()
  })

  it('warns when the backend cannot be reached and offers the CORS setting', async () => {
    server.use(http.get(`${LOCAL}/v1/api/catalogue/cases`, () => HttpResponse.error()))
    const user = mount()
    expect(await screen.findByText(/Cannot reach/)).toHaveTextContent('CORS_ALLOWED_ORIGINS=')
    await user.click(screen.getByRole('button', { name: /Local · unreachable/ }))
    expect(screen.getByRole('button', { name: /Local · unreachable/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('refreshes the list, goes back to it, and clears the request log', async () => {
    backend([live(LIVE_ID, 'The Midnight Express', 'B3TN8W4D')])
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: /The Midnight Express/ }))
    await user.click(screen.getByRole('button', { name: 'Cases' }))
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    await user.click(screen.getByText('Request log'))
    expect(screen.getAllByText('/v1/api/catalogue/cases').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Clear log' }))
    expect(screen.getByText(/Nothing yet/)).toBeInTheDocument()
  })

  it('copies the id and reference', async () => {
    backend()
    const user = mount()
    await withToken(user)
    await user.click(await screen.findByRole('button', { name: 'Create draft' }))
    await screen.findByText('Draft created.')
    await user.click(screen.getByRole('button', { name: 'Copy case ref' }))
    expect(await navigator.clipboard.readText()).toBe('NEWREF01')
    expect(await screen.findByText('Copied')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy case id' }))
    expect(await navigator.clipboard.readText()).toMatch(/^22222222-/)
  })
})
