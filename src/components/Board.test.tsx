import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Board } from './Board'
import { MembersList } from './MembersList'

const addNote = vi.fn()
const removeNote = vi.fn()
const removeMember = vi.fn()
let notes: { id: string; text: string }[] = []
let scopes: string[] = []

vi.mock('../api/client', async (orig) => {
  const mod = await orig<typeof import('../api/client')>()
  return {
    ...mod,
    api: {
      ...mod.api,
      searchBoard: async () => ({ generalNotes: notes, characterNotes: [] }),
      searchCharacters: async () => [
        { id: 'c1', name: 'Elvira', imageUrl: 'x' },
        { id: 'c2', name: 'Ramón el revisor' },
      ],
      searchMembers: async () => [
        { id: 'm1', role: 'LEAD', registeredAt: '2026-01-01T10:00:00Z' },
        { id: 'm2', role: 'DETECTIVE', name: 'Lucía', registeredAt: '2026-01-01T10:05:00Z' },
      ],
      addNote: (...a: unknown[]) => addNote(...a),
      removeNote: (...a: unknown[]) => removeNote(...a),
      removeMember: (...a: unknown[]) => removeMember(...a),
    },
  }
})
vi.mock('../auth/useLeadAuth', () => ({
  useLeadAuth: () => ({ getTokens: async () => ({ accessToken: 'access', idToken: 'id' }), userKey: 'u' }),
}))
vi.mock('../auth/useScopes', async (orig) => {
  const mod = await orig<typeof import('../auth/useScopes')>()
  return { ...mod, useScopes: () => ({ can: (s: string) => scopes.includes(s) }) }
})

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

beforeEach(() => {
  addNote.mockReset().mockResolvedValue(undefined)
  removeNote.mockReset().mockResolvedValue(undefined)
  removeMember.mockReset().mockResolvedValue(undefined)
  notes = [{ id: 'n1', text: 'Una pista' }]
  scopes = ['board:add-note', 'board:edit-note', 'board:remove-note', 'members:remove']
})

describe('Board', () => {
  it('shows initials for a suspect without a portrait, and for one whose portrait fails', async () => {
    const { container } = wrap(<Board investigationId="inv" caseId="case" />)
    expect(await screen.findByRole('radio', { name: 'Ramón el revisor' })).toBeInTheDocument()
    expect(screen.getByText('RE')).toHaveClass('mug__initials')
    const img = container.querySelector('.mug img') as HTMLImageElement
    fireEvent.error(img)
    expect(screen.getByText('E')).toHaveClass('mug__initials')
  })

  it('adds a trimmed note with a client-generated id', async () => {
    wrap(<Board investigationId="inv" caseId="case" />)
    await userEvent.type(await screen.findByLabelText('Nueva nota'), '  Nueva pista  ')
    await userEvent.click(screen.getByRole('button', { name: 'Colgar en el corcho' }))
    await waitFor(() => expect(addNote).toHaveBeenCalled())
    const note = addNote.mock.calls[0][2]
    expect(note.text).toBe('Nueva pista')
    expect(note.noteId).toMatch(/[0-9a-f-]{36}/)
  })

  it('disables adding without the scope', async () => {
    scopes = []
    wrap(<Board investigationId="inv" caseId="case" />)
    await screen.findByLabelText('Nueva nota')
    expect(screen.getByRole('button', { name: 'Colgar en el corcho' })).toBeDisabled()
  })

  it('confirms before removing a note', async () => {
    wrap(<Board investigationId="inv" caseId="case" />)
    await userEvent.click(await screen.findByRole('button', { name: /Arrancar la nota/ }))
    expect(removeNote).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name: 'Arrancar nota', hidden: true }))
    await waitFor(() => expect(removeNote).toHaveBeenCalledWith('access', 'inv', 'n1'))
  })
})

describe('MembersList removal', () => {
  it('has no remove button for the Lead and confirms for a detective', async () => {
    wrap(<MembersList investigationId="inv" />)
    const buttons = await screen.findAllByRole('button', { name: /Retirar a/ })
    expect(buttons).toHaveLength(1)
    await userEvent.click(buttons[0])
    expect(removeMember).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name: 'Retirar', hidden: true }))
    await waitFor(() => expect(removeMember).toHaveBeenCalledWith('access', 'inv', 'm2'))
  })
})
