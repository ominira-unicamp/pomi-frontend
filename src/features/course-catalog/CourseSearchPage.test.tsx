import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CourseSearchPage } from './CourseSearchPage'
import type { ReactNode } from 'react'
import {
  listAllCourses,
  listCoursesInCatalog,
  listRelatedCourses,
} from '@/catalog/data/courseCatalogApi'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))

vi.mock('@/catalog/data/courseCatalogApi', () => ({
  listUnits: vi
    .fn()
    .mockResolvedValue([{ id: 1, code: 'IC', name: 'Computação' }]),
  listCatalogs: vi.fn().mockResolvedValue([{ id: 1, year: 2026 }]),
  listCategories: vi.fn().mockResolvedValue([]),
  listTags: vi.fn().mockResolvedValue([]),
  listAllCourses: vi.fn().mockResolvedValue([]),
  listCoursesInCatalog: vi.fn().mockResolvedValue([]),
  listRelatedCourses: vi.fn().mockResolvedValue([]),
}))

describe('CourseSearchPage filters', () => {
  it('opens from both the filters button and the add-filter action on desktop', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList)
    const onSearchChange = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CourseSearchPage
          search={{ page: 1 }}
          onSearchChange={onSearchChange}
        />
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    expect(screen.getByPlaceholderText('Buscar filtro...')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Fechar$/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Mais filtros' }))
    expect(screen.getByPlaceholderText('Buscar filtro...')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Unidade/ }))
    expect(
      screen.getByRole('radio', { name: 'Todas as unidades' }),
    ).toBeTruthy()
  })
})

it('filters the complete collection locally and reuses it across searches and pages', async () => {
  const courses = Array.from({ length: 25 }, (_, index) => ({
    id: index + 1,
    code: `MA${100 + index}`,
    name: 'Cálculo',
    credits: 4,
    prefix: 'MA',
    unitId: 1,
    unitCode: 'IMECC',
    containedIn: [],
  }))
  vi.mocked(listAllCourses).mockClear().mockResolvedValue(courses)
  vi.mocked(listCoursesInCatalog).mockResolvedValue(courses.slice(0, 2))
  vi.mocked(listRelatedCourses).mockResolvedValue([courses[1]])
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const onSearchChange = vi.fn()
  const view = (search: Parameters<typeof CourseSearchPage>[0]['search']) => (
    <QueryClientProvider client={client}>
      <CourseSearchPage search={search} onSearchChange={onSearchChange} />
    </QueryClientProvider>
  )
  const { rerender } = render(view({ page: 1 }))
  expect(await screen.findByText('25 disciplinas encontradas')).toBeTruthy()
  expect(screen.queryByText('MA124')).toBeNull()
  rerender(view({ page: 2, q: 'calculo', unitId: 1 }))
  expect(await screen.findByText('MA124')).toBeTruthy()
  expect(screen.queryByText('MA100')).toBeNull()
  rerender(view({ page: 1, q: 'calculo', catalogYear: 2026, tagId: 8 }))
  expect(await screen.findByText('1 disciplina encontrada')).toBeTruthy()
  expect(screen.getByText('MA101')).toBeTruthy()
  rerender(view({ page: 1, q: 'inexistente' }))
  expect(await screen.findByText('Nenhuma disciplina encontrada')).toBeTruthy()
  expect(listAllCourses).toHaveBeenCalledTimes(1)
  expect(listCoursesInCatalog).toHaveBeenCalledTimes(1)
  expect(listRelatedCourses).toHaveBeenCalledTimes(1)
})
