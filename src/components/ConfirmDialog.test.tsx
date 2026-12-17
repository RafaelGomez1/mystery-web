import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('ignores a close reported after it has been opened again', () => {
    const onCancel = vi.fn()
    render(
      <ConfirmDialog open title="Title" confirmLabel="OK" onConfirm={vi.fn()} onCancel={onCancel}>
        body
      </ConfirmDialog>,
    )
    const dialog = screen.getByRole('dialog', { hidden: true })
    fireEvent(dialog, new Event('close'))
    expect(onCancel).not.toHaveBeenCalled()
    ;(dialog as HTMLDialogElement).close()
    expect(onCancel).toHaveBeenCalledOnce()
  })
})
