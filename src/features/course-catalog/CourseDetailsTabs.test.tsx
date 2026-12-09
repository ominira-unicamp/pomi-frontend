import { useEffect, useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { CourseDetailsTabs } from './CourseDetailsTabs'

it('carrega oferecimentos na primeira visita e preserva o painel e seus filtros ao alternar', () => {
  const mount = vi.fn()
  const unmount = vi.fn()
  function Offerings() {
    useEffect(() => {
      mount()
      return () => unmount()
    }, [])
    return <input aria-label="Busca nas turmas" defaultValue="" />
  }
  function Page() {
    const [tab, setTab] = useState<'information' | 'offerings'>('information')
    return (
      <CourseDetailsTabs
        tab={tab}
        onTabChange={setTab}
        information={<p>Informações da disciplina</p>}
        offerings={<Offerings />}
      />
    )
  }
  render(<Page />)
  expect(mount).not.toHaveBeenCalled()
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Oferecimentos' }), {
    button: 0,
    ctrlKey: false,
  })
  const input = screen.getByRole('textbox', { name: 'Busca nas turmas' })
  fireEvent.change(input, { target: { value: 'Bruno' } })
  expect(mount).toHaveBeenCalledTimes(1)
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Informações' }), {
    button: 0,
    ctrlKey: false,
  })
  expect(screen.queryByRole('textbox', { name: 'Busca nas turmas' })).toBeNull()
  expect(input.closest('[role="tabpanel"]')?.hasAttribute('hidden')).toBe(true)
  expect(unmount).not.toHaveBeenCalled()
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Oferecimentos' }), {
    button: 0,
    ctrlKey: false,
  })
  expect(screen.getByRole('textbox', { name: 'Busca nas turmas' })).toBe(input)
  expect((input as HTMLInputElement).value).toBe('Bruno')
  expect(mount).toHaveBeenCalledTimes(1)
  expect(unmount).not.toHaveBeenCalled()
})

it('abre diretamente em oferecimentos e mantém somente o painel ativo acessível', () => {
  const { rerender } = render(
    <CourseDetailsTabs
      tab="offerings"
      onTabChange={vi.fn()}
      information={<p>Informações</p>}
      offerings={<p>Turmas disponíveis</p>}
    />,
  )
  expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
  expect(
    screen.getByRole('tabpanel', { name: 'Oferecimentos' }).textContent,
  ).toBe('Turmas disponíveis')
  rerender(
    <CourseDetailsTabs
      tab="information"
      onTabChange={vi.fn()}
      information={<p>Informações</p>}
      offerings={<p>Turmas disponíveis</p>}
    />,
  )
  expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
  expect(
    screen.getByRole('tabpanel', { name: 'Informações' }).textContent,
  ).toBe('Informações')
})
