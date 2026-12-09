import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LambdaHistoryImportDialog } from './LambdaHistoryImportDialog'

vi.mock('@/hooks/useDesktopLayout', () => ({
  useDesktopLayout: () => true,
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderDialog() {
  render(
    <LambdaHistoryImportDialog
      open
      onOpenChange={vi.fn()}
      onResult={vi.fn()}
    />,
  )
  fireEvent.change(screen.getByLabelText('Usuário (RA)'), {
    target: { value: 'student-ra' },
  })
  fireEvent.change(screen.getByLabelText('Senha'), {
    target: { value: 'test-password' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Buscar histórico' }))
}

describe('LambdaHistoryImportDialog', () => {
  it('does not focus the RA field automatically when it opens', async () => {
    render(
      <LambdaHistoryImportDialog
        open
        onOpenChange={vi.fn()}
        onResult={vi.fn()}
      />,
    )

    await screen.findByRole('dialog')

    expect(document.activeElement).not.toBe(screen.getByLabelText('Usuário (RA)'))
  })

  it('explains a DAC authentication rejection and preserves the entered credentials', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(null, { status: 403, statusText: 'Forbidden' }),
        ),
    )

    renderDialog()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'A DAC não aceitou o RA e a senha. Confira os dados e tente novamente.',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Usuário (RA)').value).toBe(
      'student-ra',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Senha').value).toBe(
      'test-password',
    )
  })

  it('keeps the HTTP error for other unsuccessful responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 503,
          statusText: 'Service Unavailable',
        }),
      ),
    )

    renderDialog()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Erro 503: Service Unavailable',
    )
  })

  it('shows a connection message when the lookup cannot reach the service', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    )

    renderDialog()

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Não foi possível conectar ao serviço de consulta. Verifique sua conexão e tente novamente.',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Usuário (RA)').value).toBe(
      'student-ra',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Senha').value).toBe(
      'test-password',
    )
  })
})
