/**
 * Preview only (VITE_PREVIEW_MOCK=true): `window.mysteryPreview` lets a browser session drive the
 * stream and the sample game, so every Display state can be reached without a backend.
 * Example: mysteryPreview.note('c3', 'Tenía llave.'); mysteryPreview.emit('board.noteAdded')
 */
import type { PhoneEntry } from '../api/client'
import { previewBoard, previewBus, previewGame, previewPhone } from './fixtures'

export type PreviewEvent = { type: string; replayed: boolean; payload: Record<string, unknown> }

const api = {
  emit(type: string, payload: Record<string, unknown> = {}, replayed = false) {
    previewBus.dispatchEvent(new CustomEvent<PreviewEvent>('event', { detail: { type, replayed, payload } }))
  },
  note(characterId: string | undefined, text: string, noteId = crypto.randomUUID()) {
    previewBoard.add({ noteId, text, characterId })
    api.emit('board.noteAdded', { noteId })
    return noteId
  },
  editNote(noteId: string, text: string) {
    previewBoard.edit(noteId, text)
    api.emit('board.noteEdited', { noteId })
  },
  removeNote(noteId: string) {
    previewBoard.remove(noteId)
    api.emit('board.noteRemoved', { noteId })
  },
  phone(entry: Partial<PhoneEntry> & { type: 'message' | 'call' }) {
    const number = (previewPhone.at(-1)?.number ?? 0) + 1
    previewPhone.push({ number, phoneEventId: `p${number}`, receivedAt: new Date().toISOString(), ...entry } as PhoneEntry)
    api.emit(entry.type === 'call' ? 'phone.callReceived' : 'phone.messageReceived', { phoneEventId: `p${number}` })
  },
  game: previewGame,
}

declare global {
  interface Window {
    mysteryPreview?: typeof api
  }
}
window.mysteryPreview = api
