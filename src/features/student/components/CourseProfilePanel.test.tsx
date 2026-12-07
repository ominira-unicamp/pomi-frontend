import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CourseProfilePanel } from './CourseProfilePanel'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'

describe('CourseProfilePanel', () => {
  it('shows the profile fields with labels without requiring configuration mode', async () => {
    render(
      <CourseProfilePanel
        profile={{
          id: 1,
          name: 'Estudante',
          catalogId: 10,
          programId: 20,
          specializationId: 30,
          languageId: 40,
          entryYear: 2024,
        }}
        catalogPrograms={[
          {
            id: '50' as never,
            title: 'Computação',
            catalog: { id: '10' as never, year: 2024 },
            program: {
              id: '20' as never,
              code: '42',
              name: 'Ciência da Computação',
            },
            baseBlocks: { mandatory: [], electives: [] },
            variants: [
              {
                id: '300' as never,
                specializationId: 30,
                code: 'AA',
                name: 'Sistemas',
                blocks: { mandatory: [], electives: [] },
              },
            ],
            languages: [
              {
                id: '40' as never,
                name: 'Inglês',
                blocks: { mandatory: [], electives: [] },
              },
            ],
          },
        ]}
        onSave={vi.fn()}
      />,
    )

    expect(
      await screen.findByRole('combobox', { name: 'Catálogo' }),
    ).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Programa' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Modalidade' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Língua' })).toBeTruthy()
    expect(
      screen
        .getAllByText('Catálogo', { selector: 'label' })
        .some((element) => element.classList.contains('block')),
    ).toBe(true)
    expect(
      screen
        .getAllByText('Programa', { selector: 'label' })
        .some((element) => element.classList.contains('block')),
    ).toBe(true)
    expect(screen.queryByRole('button', { name: 'Configurar' })).toBeNull()
    expect(
      screen.getByRole<HTMLInputElement>('spinbutton', {
        name: 'Ano de ingresso',
      }).value,
    ).toBe('2024')
    const saveButton = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Salvar alterações',
    })
    expect(saveButton.disabled).toBe(true)

    fireEvent.change(
      screen.getByRole('spinbutton', { name: 'Ano de ingresso' }),
      { target: { value: '2025' } },
    )
    expect(saveButton.disabled).toBe(false)
  })
  it('opens the academic profile in a dialog with a populated catalog and permits editing', async () => {
    render(
      <ResponsiveDialog
        open
        onOpenChange={vi.fn()}
        title="Editar curso e ingresso"
      >
        <CourseProfilePanel
          profile={{
            id: 1,
            name: 'Estudante',
            catalogId: 2023,
            programId: 42,
            specializationId: null,
            languageId: null,
            entryYear: 2023,
          }}
          catalogPrograms={Array.from({ length: 60 }, (_, index) => ({
            id: String(index + 1) as never,
            title: 'Computação',
            catalog: { id: String(2026 - index) as never, year: 2026 - index },
            program: { id: '42' as never, code: '42', name: 'Computação' },
            baseBlocks: { mandatory: [], electives: [] },
            variants: [],
            languages: [],
          }))}
          onSave={vi.fn()}
        />
      </ResponsiveDialog>,
    )
    const catalog = await screen.findByRole('combobox', { name: 'Catálogo' })
    fireEvent.focus(catalog)
    expect(
      await screen.findByRole('option', { name: 'Catálogo 2023' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('option', { name: 'Catálogo 2023' }))
    fireEvent.change(
      screen.getByRole('spinbutton', { name: 'Ano de ingresso' }),
      { target: { value: '2024' } },
    )
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Salvar alterações',
      }).disabled,
    ).toBe(false)
  })
})

it('preserves unavailable saved references instead of silently clearing them', async () => {
  const onSave = vi.fn()
  const onDirtyChange = vi.fn()
  const onValidityChange = vi.fn()
  render(
    <CourseProfilePanel
      profile={{
        id: 1,
        name: 'Estudante',
        catalogId: 10,
        programId: 20,
        specializationId: 30,
        languageId: 40,
        entryYear: 2024,
      }}
      catalogPrograms={[]}
      onSave={onSave}
      onDirtyChange={onDirtyChange}
      onValidityChange={onValidityChange}
      allowUnchanged
    />,
  )
  await screen.findByText(/O curso salvo não está disponível neste catálogo/)
  expect(onDirtyChange).toHaveBeenLastCalledWith(false)
  expect(onValidityChange).toHaveBeenLastCalledWith(false)
  const save = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Salvar alterações',
  })
  expect(save.disabled).toBe(true)
  fireEvent.change(
    screen.getByRole('spinbutton', { name: 'Ano de ingresso' }),
    { target: { value: '2025' } },
  )
  fireEvent.click(save)
  expect(onSave).not.toHaveBeenCalled()
})
