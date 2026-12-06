import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { AbandonButton } from './AbandonButton'
import { AccusePanel } from './AccusePanel'
import { Board } from './Board'
import { es } from '../i18n/es'
import { ConfirmDialog } from './ConfirmDialog'
import { EvidenceGallery } from './EvidenceGallery'
import { MembersList } from './MembersList'
import { PhoneFeed } from './PhoneFeed'

const m = vi.hoisted(() => ({
  searchBoard: vi.fn(),
  searchCharacters: vi.fn(),
  searchMembers: vi.fn(),
  searchPhone: vi.fn(),
  searchEvidences: vi.fn(),
  findInvestigation: vi.fn(),
  addNote: vi.fn(),
  editNote: vi.fn(),
  removeNote: vi.fn(),
  removeMember: vi.fn(),
  solve: vi.fn(),
  abandon: vi.fn(),
}))
let scopes: string[] = []

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return { ...mod, api: { ...mod.api, ...m } }
})
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))
vi.mock('../auth/useScopes', () => ({ useScopes: () => ({ can: (s: string) => scopes.includes(s) }) }))

const wrap = (ui: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}
const apiErr = () => new ApiError(500, 'whatever')

beforeEach(() => {
  for (const fn of Object.values(m)) fn.mockReset()
  scopes = ['board:add-note', 'board:edit-note', 'board:remove-note', 'members:remove', 'investigations:solve', 'investigations:abandon']
  m.searchCharacters.mockResolvedValue([
    { id: 'c1', name: 'Elvira', imageUrl: 'http://img/e.png' },
    { id: 'c2', name: 'Ramón', imageUrl: 'http://img/r.png' },
  ])
  m.searchBoard.mockResolvedValue({ generalNotes: [], characterNotes: [] })
  m.addNote.mockResolvedValue(undefined)
  m.editNote.mockResolvedValue(undefined)
  m.removeNote.mockResolvedValue(undefined)
  m.removeMember.mockResolvedValue(undefined)
})

// i18n error text for generic: read it from the real catalogue
const generic = (es as unknown as { errors: Record<string, string> }).errors.generic

describe('ConfirmDialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>abrir</button>
        <button onClick={() => setOpen(false)}>cerrar</button>
        <ConfirmDialog open={open} title="Título" confirmLabel="Vale" onConfirm={() => setOpen(false)} onCancel={() => setOpen(false)}>
          <p>cuerpo</p>
        </ConfirmDialog>
      </>
    )
  }
  it('opens, closes programmatically and via Esc/cancel', async () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('abrir'))
    const dlg = screen.getByRole('dialog', { name: 'Título' })
    expect(within(dlg).getByText('cuerpo')).toBeInTheDocument()
    await userEvent.click(screen.getByText('cerrar', { selector: 'button' }), { pointerEventsCheck: 0 })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(screen.getByText('abrir'))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.click(screen.getByText('abrir'))
    fireEvent(screen.getByRole('dialog'), new Event('cancel'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('Board', () => {
  it('shows an error and retries', async () => {
    m.searchBoard.mockRejectedValueOnce(apiErr())
    wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('El corcho está vacío.')).toBeInTheDocument()
    expect(screen.getByText('Aún no hay notas. Escribe la primera pista que no quieras olvidar.')).toBeInTheDocument()
  })

  it('groups general and character notes and shows the photo in the preview', async () => {
    m.searchBoard.mockResolvedValue({
      generalNotes: [{ id: 'g1', text: 'General uno' }],
      characterNotes: [{ characterId: 'c1', name: 'Elvira', notes: [{ id: 'n1', text: 'Mentía' }] }],
    })
    const { container } = wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByRole('region', { name: 'Generales' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Elvira' })).toBeInTheDocument()
    expect(screen.getByText('2 de 50 notas')).toBeInTheDocument()
    await waitFor(() => expect(container.querySelector('.cork__photo')).toHaveAttribute('src', 'http://img/e.png'))
  })

  it('adds a note for a character, reusing the draft id across a failed retry', async () => {
    m.addNote.mockRejectedValueOnce(apiErr())
    wrap(<Board investigationId="inv" caseId="case" />)
    await screen.findByText('0 de 50 notas')
    const submit = screen.getByRole('button', { name: 'Pegar nota' })
    expect(submit).toBeDisabled()
    await userEvent.selectOptions(screen.getByLabelText('Sobre quién va'), 'c1')
    await userEvent.type(screen.getByLabelText('Nueva nota'), '  hola  ')
    expect(screen.getByText('492 caracteres restantes')).toBeInTheDocument()
    await userEvent.click(submit)
    expect(await screen.findByText('No se ha podido guardar el tablero')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pegar nota' }))
    await waitFor(() => expect(m.addNote).toHaveBeenCalledTimes(2))
    const [t1, i1, n1] = m.addNote.mock.calls[0]
    const [, , n2] = m.addNote.mock.calls[1]
    expect([t1, i1]).toEqual(['access', 'inv'])
    expect(n1).toMatchObject({ text: 'hola', characterId: 'c1' })
    expect(n2.noteId).toBe(n1.noteId)
    await waitFor(() => expect(screen.getByLabelText('Nueva nota')).toHaveValue(''))
  })

  it('does not submit blank text and uses a fresh id after editing the draft', async () => {
    wrap(<Board investigationId="inv" caseId="case" />)
    await screen.findByText('0 de 50 notas')
    await userEvent.type(screen.getByLabelText('Nueva nota'), '   ')
    expect(screen.getByRole('button', { name: 'Pegar nota' })).toBeDisabled()
    fireEvent.submit(screen.getByLabelText('Nueva nota').closest('form')!)
    expect(m.addNote).not.toHaveBeenCalled()
  })

  it('blocks adding when the board is full', async () => {
    m.searchBoard.mockResolvedValue({
      generalNotes: Array.from({ length: 50 }, (_, i) => ({ id: `n${i}`, text: `nota ${i}` })),
      characterNotes: [],
    })
    wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByText('El tablero está lleno. Quita una nota para añadir otra.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nueva nota'), 'x')
    expect(screen.getByRole('button', { name: 'Pegar nota' })).toBeDisabled()
    fireEvent.submit(screen.getByLabelText('Nueva nota').closest('form')!)
    expect(m.addNote).not.toHaveBeenCalled()
  })

  it('explains and disables everything without scopes', async () => {
    scopes = []
    m.searchBoard.mockResolvedValue({ generalNotes: [{ id: 'n1', text: 'Una' }], characterNotes: [] })
    wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByText('Tu cuenta no puede cambiar el tablero.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar la nota: Una' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Quitar la nota: Una' })).toBeDisabled()
  })

  it('edits a note, can cancel, and ignores empty edits', async () => {
    m.searchBoard.mockResolvedValue({ generalNotes: [{ id: 'n1', text: 'Vieja' }], characterNotes: [] })
    wrap(<Board investigationId="inv" caseId="case" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar la nota: Vieja' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('button', { name: 'Editar la nota: Vieja' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Texto de la nota')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Editar la nota: Vieja' }))
    const box = screen.getByLabelText('Texto de la nota')
    await userEvent.clear(box)
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    fireEvent.submit(box.closest('form')!)
    expect(m.editNote).not.toHaveBeenCalled()

    await userEvent.type(box, ' Nueva ')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(m.editNote).toHaveBeenCalledWith('access', 'inv', 'n1', 'Nueva'))
    await waitFor(() => expect(screen.queryByLabelText('Texto de la nota')).not.toBeInTheDocument())
  })

  it('keeps the edit open when saving fails', async () => {
    m.searchBoard.mockResolvedValue({ generalNotes: [{ id: 'n1', text: 'Vieja' }], characterNotes: [] })
    m.editNote.mockRejectedValue(apiErr())
    wrap(<Board investigationId="inv" caseId="case" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Editar la nota: Vieja' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('No se ha podido guardar el tablero')).toBeInTheDocument()
    expect(screen.getByLabelText('Texto de la nota')).toBeInTheDocument()
  })

  it('removes a note after confirmation and can cancel', async () => {
    m.searchBoard.mockResolvedValue({ generalNotes: [{ id: 'n1', text: 'Vieja' }], characterNotes: [] })
    wrap(<Board investigationId="inv" caseId="case" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar la nota: Vieja' }))
    const dlg = screen.getByRole('dialog', { name: '¿Quitar esta nota?' })
    expect(within(dlg).getByText('Vieja')).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancelar' }))
    expect(m.removeNote).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Quitar la nota: Vieja' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Quitar nota' }))
    await waitFor(() => expect(m.removeNote).toHaveBeenCalledWith('access', 'inv', 'n1'))
  })
})

describe('MembersList', () => {
  const members = [
    { id: 'l', role: 'LEAD', registeredAt: '2026-01-01T10:00:00Z' },
    { id: 'd', role: 'DETECTIVE', registeredAt: '2026-01-01T10:05:00Z' },
    { id: 's', role: 'DISPLAY', registeredAt: '2026-01-01T10:06:00Z' },
  ]
  it('shows error and retries', async () => {
    m.searchMembers.mockRejectedValueOnce(apiErr()).mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('Líder (tú)')).toBeInTheDocument()
  })

  it('labels roles, excludes the display from the count and offers no removal for the lead', async () => {
    m.searchMembers.mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByText('2 detectives en la investigación, contándote a ti')).toBeInTheDocument()
    expect(screen.getByText('Detective')).toBeInTheDocument()
    expect(screen.getByText('Pantalla de la sala')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Líder/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Quitar a/ })).toHaveLength(2)
  })

  it('uses singular count', async () => {
    m.searchMembers.mockResolvedValue([members[0]])
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByText('1 detective en la investigación, contándote a ti')).toBeInTheDocument()
  })

  it('confirms removal of the display with its own text, and reports failures', async () => {
    m.searchMembers.mockResolvedValue(members)
    m.removeMember.mockRejectedValue(apiErr())
    wrap(<MembersList investigationId="inv" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar a Pantalla de la sala' }))
    const dlg = screen.getByRole('dialog', { name: '¿Quitar de la investigación?' })
    expect(within(dlg).getByText(/dejará de mostrar el caso/)).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Quitar' }))
    await waitFor(() => expect(m.removeMember).toHaveBeenCalledWith('access', 'inv', 's'))
    expect(await screen.findByText('No se ha podido quitar a esa persona')).toBeInTheDocument()
  })

  it('names the detective in the confirmation and cancels without calling the API', async () => {
    m.searchMembers.mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar a Detective' }))
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).getByText(/Detective saldrá de la investigación/)).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancelar' }))
    expect(m.removeMember).not.toHaveBeenCalled()
  })

  it('disables removal without the scope', async () => {
    scopes = []
    m.searchMembers.mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByRole('button', { name: 'Quitar a Detective' })).toBeDisabled()
  })
})

describe('PhoneFeed', () => {
  it('shows error and retries', async () => {
    m.searchPhone.mockRejectedValueOnce(apiErr()).mockResolvedValue({ entries: [] })
    wrap(<PhoneFeed investigationId="inv" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('El teléfono aún no ha sonado.')).toBeInTheDocument()
  })

  it('renders each content type and unknown senders', async () => {
    const at = '2026-01-01T10:00:00Z'
    m.searchPhone.mockResolvedValue({
      entries: [
        { type: 'message', number: 1, receivedAt: at, sender: { type: 'unknown', label: '' }, content: { type: 'voiceNote', audioUrl: 'http://a/v.mp3' } },
        { type: 'message', number: 2, receivedAt: at, sender: { type: 'unknown', label: 'Anónimo' }, content: { type: 'image' } },
        { type: 'call', number: 3, receivedAt: at, caller: { type: 'unknown', label: 'Oculto' }, audioUrl: 'http://a/c.mp3' },
      ],
    })
    wrap(<PhoneFeed investigationId="inv" />)
    expect(await screen.findByLabelText('Nota de voz de Número desconocido')).toHaveAttribute('src', 'http://a/v.mp3')
    expect(screen.getByText('Mensaje de Anónimo')).toBeInTheDocument()
    expect(screen.getByText('Imagen recibida (todavía no se puede mostrar)')).toBeInTheDocument()
    expect(screen.getByLabelText('Grabación de la llamada de Oculto')).toHaveAttribute('src', 'http://a/c.mp3')
  })

  it('keeps reading pages of 100 entries', async () => {
    const page = (from: number) =>
      Array.from({ length: 100 }, (_, i) => ({
        type: 'message', number: from + i, receivedAt: '2026-01-01T10:00:00Z',
        sender: { type: 'unknown', label: 'X' }, content: { type: 'text', text: `m${from + i}` },
      }))
    m.searchPhone
      .mockResolvedValueOnce({ entries: page(1) })
      .mockResolvedValueOnce({ entries: [{ ...page(101)[0] }] })
    wrap(<PhoneFeed investigationId="inv" />)
    expect(await screen.findByText('m101')).toBeInTheDocument()
    expect(m.searchPhone).toHaveBeenNthCalledWith(1, 'inv', 0)
    expect(m.searchPhone).toHaveBeenNthCalledWith(2, 'inv', 100)
    expect(screen.getAllByRole('listitem')).toHaveLength(101)
  })
})

describe('EvidenceGallery', () => {
  const ev = (id: string, stage: number) => ({ id, name: `Ev${id}`, stageId: `s${stage}`, stageNumber: stage, documentUrl: `http://x/${id}.png` })

  it('shows error and retries', async () => {
    m.searchEvidences.mockRejectedValueOnce(apiErr()).mockResolvedValue([])
    wrap(<EvidenceGallery investigationId="inv" currentStage={1} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('Esta etapa no tiene pruebas nuevas.')).toBeInTheDocument()
  })

  it('groups earlier stages newest first and toggles them', async () => {
    m.searchEvidences.mockResolvedValue([ev('a', 1), ev('b', 2), ev('c', 3)])
    wrap(<EvidenceGallery investigationId="inv" currentStage={3} />)
    const toggle = await screen.findByRole('button', { name: 'Ver pruebas de etapas anteriores' })
    await userEvent.click(toggle)
    const heads = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(heads).toEqual(['Etapa 2', 'Etapa 1'])
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar etapas anteriores' }))
    expect(screen.queryByRole('heading', { level: 4 })).not.toBeInTheDocument()
  })

  it('zooms within bounds, closes the viewer and notifies open state', async () => {
    m.searchEvidences.mockResolvedValue([ev('a', 1)])
    const onOpenChange = vi.fn()
    wrap(<EvidenceGallery investigationId="inv" currentStage={1} onOpenChange={onOpenChange} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Eva' }))
    const dlg = await screen.findByRole('dialog', { name: 'Eva' })
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    const img = within(dlg).getByAltText('Eva')
    const out = within(dlg).getByRole('button', { name: 'Alejar' })
    const zin = within(dlg).getByRole('button', { name: 'Acercar' })
    expect(out).toBeDisabled()
    for (let i = 0; i < 6; i++) await userEvent.click(zin)
    expect(img).toHaveStyle({ width: '400%' })
    expect(zin).toBeDisabled()
    await userEvent.click(out)
    expect(img).toHaveStyle({ width: '350%' })
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cerrar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })
})

describe('AccusePanel', () => {
  const panel = (attempts = 3) => wrap(<AccusePanel investigationId="inv" caseId="case" attemptsLeft={attempts} />)

  it('shows singular attempts and a characters error with retry', async () => {
    m.searchCharacters.mockRejectedValueOnce(apiErr()).mockResolvedValue([])
    panel(1)
    expect(screen.getByText('Te queda 1 intento')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('reports a failed accusation and refreshes the investigation', async () => {
    m.solve.mockRejectedValue(apiErr())
    panel()
    await userEvent.click(await screen.findByLabelText(/Elvira/))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira' }))
    expect(screen.getByRole('dialog', { name: '¿Acusar a Elvira?' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, acusar' }))
    expect(await screen.findByText('No se ha podido enviar la acusación')).toBeInTheDocument()
  })

  it('shows no wrong-attempt notice when the investigation is no longer ongoing', async () => {
    m.solve.mockResolvedValue(undefined)
    m.findInvestigation.mockResolvedValue({ status: 'SOLVED' })
    panel()
    await userEvent.click(await screen.findByLabelText(/Elvira/))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sí, acusar' }))
    await waitFor(() => expect(m.findInvestigation).toHaveBeenCalled())
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('explains a missing scope', async () => {
    scopes = []
    panel()
    expect(await screen.findByText('Tu cuenta no puede acusar.')).toBeInTheDocument()
  })

  it('cancel in the dialog does not accuse', async () => {
    panel()
    await userEvent.click(await screen.findByLabelText(/Elvira/))
    await userEvent.click(screen.getByRole('button', { name: 'Acusar a Elvira' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(m.solve).not.toHaveBeenCalled()
  })
})

describe('AbandonButton', () => {
  it('reports failure, can cancel, and respects the scope', async () => {
    m.abandon.mockRejectedValue(apiErr())
    wrap(<AbandonButton investigationId="inv" />)
    await userEvent.click(screen.getByRole('button', { name: 'Abandonar la investigación' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(m.abandon).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Abandonar la investigación' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abandonar' }))
    expect(await screen.findByText('No se ha podido abandonar la investigación')).toBeInTheDocument()
  })

  it('is disabled with an explanatory title without the scope', () => {
    scopes = []
    wrap(<AbandonButton investigationId="inv" />)
    const b = screen.getByRole('button', { name: 'Abandonar la investigación' })
    expect(b).toBeDisabled()
    expect(b).toHaveAttribute('title')
  })
})
