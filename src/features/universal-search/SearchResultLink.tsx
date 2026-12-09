import { useRef } from 'react'
import { Command } from 'cmdk'
import type { ReactNode } from 'react'
import type { SearchDocument } from './model'
import { ContextLink as Link } from '@/app/navigation/NavigationContext'

export function SearchResultLink({
  result,
  children,
  onSelect,
  command = false,
}: {
  result: SearchDocument
  children: ReactNode
  onSelect?: () => void
  command?: boolean
}) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  const selecting = useRef(false)
  const pointerSelecting = useRef(false)
  const props = {
    className: `pomi-focus block rounded-md px-3 ${command ? 'py-1.5 data-[selected=true]:bg-accent/60' : 'py-3 hover:bg-muted'} [overflow-wrap:anywhere]`,
    children,
    onClick: onSelect,
    ref: linkRef,
  }
  const link = (() => {
    switch (result.category) {
      case 'courses':
        return (
          <Link
            {...props}
            to="/disciplinas/$courseCode"
            params={{ courseCode: result.code! }}
          />
        )
      case 'programs':
        return (
          <Link
            {...props}
            to="/cursos/$programId"
            params={{ programId: result.id }}
            search={{ tab: 'full' }}
          />
        )
      case 'professors':
        return (
          <Link
            {...props}
            to="/professores/$professorId"
            params={{ professorId: result.id }}
            search={{}}
          />
        )
      case 'tags':
        return (
          <Link
            {...props}
            to="/taxonomia/tags/$tagId"
            params={{ tagId: result.id }}
            search={{ page: 1 }}
          />
        )
      case 'groups':
        return (
          <Link
            {...props}
            to="/grupos/$groupId"
            params={{ groupId: result.id }}
          />
        )
      case 'events':
        return (
          <Link
            {...props}
            to="/eventos/$eventId"
            params={{ eventId: result.id }}
          />
        )
      case 'people':
        return (
          <Link
            {...props}
            to="/perfis/$publicId"
            params={{ publicId: result.id }}
          />
        )
      case 'exchange':
        return (
          <Link
            {...props}
            to="/editais-de-intercambio"
            search={{ search: result.title, page: 1 }}
          />
        )
      case 'curricula':
        return (
          <Link
            {...props}
            to="/planejamentos-de-curriculo/$planejamentoId"
            params={{ planejamentoId: result.id }}
          />
        )
      case 'plans':
        return (
          <Link
            {...props}
            to="/planejamentos-de-semestre/$planejamentoId"
            params={{ planejamentoId: result.id }}
          />
        )
      case 'history':
        return (
          <Link
            {...props}
            to="/situacao-do-curso"
            search={{ tab: 'history', attemptId: Number(result.id) }}
          />
        )
    }
  })()
  if (!command) return link
  return (
    <Command.Item
      asChild
      value={`${result.category} ${result.id} ${result.title} ${result.code ?? ''}`}
      onPointerDown={() => {
        pointerSelecting.current = true
        window.setTimeout(() => {
          pointerSelecting.current = false
        }, 0)
      }}
      onSelect={() => {
        if (selecting.current || pointerSelecting.current) return
        selecting.current = true
        linkRef.current?.click()
        selecting.current = false
      }}
    >
      {link}
    </Command.Item>
  )
}
