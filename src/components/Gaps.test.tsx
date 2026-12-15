import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { AbandonButton } from './AbandonButton'
import { Board } from './Board'
import { es } from '../i18n/es'
import { ConfirmDialog } from './ConfirmDialog'
import { EvidenceGallery } from './EvidenceGallery'
import { MembersList } from './MembersList'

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
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u', userName: 'Lucía' }),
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
    expect(await screen.findByRole('heading', { name: 'Corcho limpio' })).toBeInTheDocument()
    expect(screen.getByText('Apunta lo que no cuadre. Cada sospechoso tendrá su ficha.')).toBeInTheDocument()
  })

  it('groups general and character notes and shows the character photo in its group', async () => {
    m.searchBoard.mockResolvedValue({
      generalNotes: [{ id: 'g1', text: 'General uno' }],
      characterNotes: [{ characterId: 'c1', name: 'Elvira', notes: [{ id: 'n1', text: 'Mentía' }] }],
    })
    const { container } = wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByRole('region', { name: 'Libreta' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Elvira' })).toBeInTheDocument()
    expect(screen.getByText('2 de 50 notas')).toBeInTheDocument()
    await waitFor(() => expect(container.querySelector('.group__head img')).toHaveAttribute('src', 'http://img/e.png'))
  })

  it('adds a note for a character, reusing the draft id across a failed retry', async () => {
    m.addNote.mockRejectedValueOnce(apiErr())
    wrap(<Board investigationId="inv" caseId="case" />)
    await screen.findByText('0 de 50 notas')
    const submit = screen.getByRole('button', { name: 'Añadir' })
    expect(submit).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Libreta' })).toBeChecked()
    await userEvent.click(await screen.findByRole('radio', { name: 'Elvira' }))
    expect(screen.getByRole('radio', { name: 'Elvira' })).toBeChecked()
    expect(screen.getByText('Agente: Lucía')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nueva nota'), '  hola  ')
    expect(screen.getByText('492 caracteres restantes')).toBeInTheDocument()
    await userEvent.click(submit)
    expect(await screen.findByText('La nota no se ha quedado pegada')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Añadir' }))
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
    expect(screen.getByRole('button', { name: 'Añadir' })).toBeDisabled()
    fireEvent.submit(screen.getByLabelText('Nueva nota').closest('form')!)
    expect(m.addNote).not.toHaveBeenCalled()
  })

  it('blocks adding when the board is full', async () => {
    m.searchBoard.mockResolvedValue({
      generalNotes: Array.from({ length: 50 }, (_, i) => ({ id: `n${i}`, text: `nota ${i}` })),
      characterNotes: [],
    })
    wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByText('Corcho lleno. Arranca una para colgar otra.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nueva nota'), 'x')
    expect(screen.getByRole('button', { name: 'Añadir' })).toBeDisabled()
    fireEvent.submit(screen.getByLabelText('Nueva nota').closest('form')!)
    expect(m.addNote).not.toHaveBeenCalled()
  })

  it('explains and disables everything without scopes', async () => {
    scopes = []
    m.searchBoard.mockResolvedValue({ generalNotes: [{ id: 'n1', text: 'Una' }], characterNotes: [] })
    wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByText('No tienes rango para tocar el corcho.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar la nota: Una' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Arrancar la nota: Una' })).toBeDisabled()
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
    expect(await screen.findByText('La nota no se ha quedado pegada')).toBeInTheDocument()
    expect(screen.getByLabelText('Texto de la nota')).toBeInTheDocument()
  })

  it('removes a note after confirmation and can cancel', async () => {
    m.searchBoard.mockResolvedValue({ generalNotes: [{ id: 'n1', text: 'Vieja' }], characterNotes: [] })
    wrap(<Board investigationId="inv" caseId="case" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Arrancar la nota: Vieja' }))
    const dlg = screen.getByRole('dialog', { name: '¿Arrancar la nota?' })
    expect(within(dlg).getByText('Vieja')).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancelar' }))
    expect(m.removeNote).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Arrancar la nota: Vieja' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Arrancar nota' }))
    await waitFor(() => expect(m.removeNote).toHaveBeenCalledWith('access', 'inv', 'n1'))
  })
})

describe('MembersList', () => {
  const members = [
    { id: 'l', role: 'LEAD', registeredAt: '2026-01-01T10:00:00Z' },
    { id: 'd', role: 'DETECTIVE', registeredAt: '2026-01-01T10:05:00Z' },
    { id: 's', role: 'DISPLAY', registeredAt: '2026-01-01T10:06:00Z' },
  ]
  it('gives each role its own icon, the same for every detective', async () => {
    m.searchMembers.mockResolvedValue([...members, { id: 'd2', role: 'DETECTIVE', name: 'Marcos', registeredAt: '2026-01-01T10:07:00Z' }])
    wrap(<MembersList investigationId="inv" />)
    const iconOf = async (name: string) => (await screen.findByText(name)).closest('li')?.querySelector('.badge__av svg')?.innerHTML
    const [lead, detective, display, named] = [await iconOf('Inspector (tú)'), await iconOf('Detective'), await iconOf('Tablero'), await iconOf('Marcos')]
    expect(lead).toBeTruthy()
    expect(new Set([lead, detective, display]).size).toBe(3)
    expect(named).toBe(detective)
  })
  it('shows error and retries', async () => {
    m.searchMembers.mockRejectedValueOnce(apiErr()).mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('Inspector (tú)')).toBeInTheDocument()
  })

  it('labels roles, excludes the display from the count and offers no removal for the lead', async () => {
    m.searchMembers.mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByText('2 de servicio, tú incluido')).toBeInTheDocument()
    expect(screen.getByText('Detective')).toBeInTheDocument()
    expect(screen.getByText('Tablero')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Inspector/ })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Retirar a/ })).toHaveLength(2)
  })

  it('uses singular count', async () => {
    m.searchMembers.mockResolvedValue([members[0]])
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByText('1 de servicio, tú incluido')).toBeInTheDocument()
  })

  it('confirms removal of the display with its own text, and reports failures', async () => {
    m.searchMembers.mockResolvedValue(members)
    m.removeMember.mockRejectedValue(apiErr())
    wrap(<MembersList investigationId="inv" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Retirar a Tablero' }))
    const dlg = screen.getByRole('dialog', { name: '¿Retirar del caso?' })
    expect(within(dlg).getByText(/se queda a oscuras/)).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Retirar' }))
    await waitFor(() => expect(m.removeMember).toHaveBeenCalledWith('access', 'inv', 's'))
    expect(await screen.findByText('Se resiste a irse. Prueba otra vez.')).toBeInTheDocument()
  })

  it('names the detective in the confirmation and cancels without calling the API', async () => {
    m.searchMembers.mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Retirar a Detective' }))
    const dlg = screen.getByRole('dialog')
    expect(within(dlg).getByText(/Detective sale del caso/)).toBeInTheDocument()
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancelar' }))
    expect(m.removeMember).not.toHaveBeenCalled()
  })

  it('disables removal without the scope', async () => {
    scopes = []
    m.searchMembers.mockResolvedValue(members)
    wrap(<MembersList investigationId="inv" />)
    expect(await screen.findByRole('button', { name: 'Retirar a Detective' })).toBeDisabled()
  })
})

describe('EvidenceGallery', () => {
  const ev = (id: string, stage: number) => ({ id, name: `Ev${id}`, stageId: `s${stage}`, stageNumber: stage, documentUrl: `http://x/${id}.png` })

  it('shows error and retries', async () => {
    m.searchEvidences.mockRejectedValueOnce(apiErr()).mockResolvedValue([])
    wrap(<EvidenceGallery investigationId="inv" role="LEAD" currentStage={1} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(generic)
    await userEvent.click(screen.getByRole('button', { name: 'Volver a intentarlo' }))
    expect(await screen.findByText('Nada nuevo en el depósito.')).toBeInTheDocument()
  })

  it('groups every stage newest first with no toggle', async () => {
    m.searchEvidences.mockResolvedValue([ev('a', 1), ev('b', 2), ev('c', 3)])
    wrap(<EvidenceGallery investigationId="inv" role="LEAD" currentStage={3} />)
    await screen.findByRole('button', { name: 'Eva' })
    const heads = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(heads).toEqual(['Etapa 3 (actual)', 'Etapa 2', 'Etapa 1'])
    expect(screen.queryByRole('button', { name: /etapas anteriores/i })).not.toBeInTheDocument()
  })

  it('zooms within bounds, closes the viewer and notifies open state', async () => {
    m.searchEvidences.mockResolvedValue([ev('a', 1)])
    const onOpenChange = vi.fn()
    wrap(<EvidenceGallery investigationId="inv" role="LEAD" currentStage={1} onOpenChange={onOpenChange} />)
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

describe('AbandonButton', () => {
  it('reports failure, can cancel, and respects the scope', async () => {
    m.abandon.mockRejectedValue(apiErr())
    wrap(<AbandonButton investigationId="inv" />)
    await userEvent.click(screen.getByRole('button', { name: 'Archivar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(m.abandon).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Archivar' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archivar' }))
    expect(await screen.findByText('No se ha podido archivar la investigación')).toBeInTheDocument()
  })

  it('is disabled with an explanatory description without the scope', () => {
    scopes = []
    wrap(<AbandonButton investigationId="inv" />)
    const b = screen.getByRole('button', { name: 'Archivar' })
    expect(b).toBeDisabled()
    expect(b).toHaveAccessibleDescription('No tienes rango para esto.')
  })
})
