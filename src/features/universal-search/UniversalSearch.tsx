import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Command } from 'cmdk'
import { Search, X } from 'lucide-react'
import { SearchResults } from './SearchResults'
import { useSearchInvalidation } from './useUniversalSearch'
import type { SearchState } from './model'
import { ResponsiveDialog } from '@/components/patterns/ResponsiveDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NavigationContextScope } from '@/app/navigation/NavigationContext'
import { useDesktopLayout } from '@/hooks/useDesktopLayout'
import { PageContainer, PageHeader } from '@/components/PageLayout'

export function UniversalSearchTrigger() {
  const desktop = useDesktopLayout()
  useSearchInvalidation()
  return desktop ? <DesktopSearch /> : <MobileSearch />
}

function MobileSearch() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const inputId = 'universal-search'
  const focusSearch = (event: Event) => {
    event.preventDefault()
    requestAnimationFrame(() => document.getElementById(inputId)?.focus())
  }
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (event.repeat || document.querySelector('[role="dialog"]')) return
        event.preventDefault()
        setQuery('')
        setOpen(true)
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(value) => {
        if (value) setQuery('')
        setOpen(value)
      }}
      title="Buscar no POMI"
      description="Encontre conteúdos pelo código, nome ou título."
      dialogContentClassName="max-h-[85dvh] sm:max-w-2xl"
      sheetContentClassName="!inset-0 !h-dvh !max-h-dvh !rounded-none !border-0"
      bodyClassName="min-h-0 overflow-y-auto pt-4"
      onOpenAutoFocus={focusSearch}
      trigger={
        <Button
          variant="ghost"
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          aria-label="Buscar no POMI"
        >
          <Search className="size-5" />
          <span className="hidden lg:inline">Buscar</span>
          <kbd className="hidden text-xs text-muted-foreground xl:inline">
            Ctrl K
          </kbd>
        </Button>
      }
    >
      {open && (
        <>
          <label htmlFor="universal-search" className="sr-only">
            Código, nome ou título
          </label>
          <Input
            id={inputId}
            type="search"
            maxLength={120}
            value={query}
            placeholder="Código, nome ou título"
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="mt-4">
            <NavigationContextScope
              pathname="/busca"
              search={{ q: query.trim() }}
            >
              <SearchResults
                query={query}
                active={open}
                preview
                onSelect={() => setOpen(false)}
              />
            </NavigationContextScope>
          </div>
          {query.trim().length >= 2 && (
            <Link
              className="pomi-focus mt-5 block border-t border-border py-3 font-bold text-primary"
              to="/busca"
              search={{ q: query.trim() }}
              onClick={() => setOpen(false)}
            >
              Ver todos os resultados
            </Link>
          )}
        </>
      )}
    </ResponsiveDialog>
  )
}

function DesktopSearch() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [panelStyle, setPanelStyle] = useState<{
    left: number
    top: number
    width: number
  }>()

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (event.repeat || document.querySelector('[role="dialog"]')) return
        event.preventDefault()
        setOpen(true)
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  useEffect(() => {
    if (!open) return
    const positionPanel = () => {
      const bounds = rootRef.current?.getBoundingClientRect()
      if (!bounds) return
      const width = Math.min(672, window.innerWidth - 32)
      const left = Math.min(
        Math.max(16, bounds.left + bounds.width / 2 - width / 2),
        window.innerWidth - width - 16,
      )
      setPanelStyle({ left, top: bounds.bottom + 8, width })
    }
    positionPanel()
    window.addEventListener('resize', positionPanel)
    window.addEventListener('scroll', positionPanel, true)
    const resizeObserver = new ResizeObserver(positionPanel)
    if (rootRef.current) {
      resizeObserver.observe(rootRef.current)
      if (rootRef.current.parentElement) {
        resizeObserver.observe(rootRef.current.parentElement)
      }
    }
    return () => {
      window.removeEventListener('resize', positionPanel)
      window.removeEventListener('scroll', positionPanel, true)
      resizeObserver.disconnect()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const listener = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', listener)
    return () => window.removeEventListener('pointerdown', listener)
  }, [open])

  return (
    <div ref={rootRef} className="relative w-[min(10rem,12vw)] min-w-40">
      <Command
        label="Buscar no POMI"
        shouldFilter={false}
        loop
        className="relative"
      >
        <div className="flex items-center gap-1 rounded-full border-2 border-input bg-sidebar px-2 text-sidebar-foreground shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background">
          <Search
            aria-hidden="true"
            className="size-4 shrink-0 text-sidebar-foreground/70"
          />
          <Command.Input
            ref={inputRef}
            value={query}
            onValueChange={(value) => {
              setQuery(value)
              setOpen(true)
            }}
            maxLength={120}
            placeholder="Buscar no POMI"
            aria-label="Código, nome ou título"
            aria-autocomplete="list"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm text-sidebar-foreground outline-none ring-0 placeholder:text-sidebar-foreground/70 focus-visible:ring-0"
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                setOpen(false)
              }
            }}
          />
          {query && (
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              aria-label="Limpar busca"
              onClick={() => {
                setQuery('')
                setOpen(true)
                inputRef.current?.focus()
              }}
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
        {open && panelStyle && (
          <Command.List
            style={panelStyle}
            className="fixed z-50 max-h-[min(70vh,36rem)] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-lg"
          >
            <NavigationContextScope
              pathname="/busca"
              search={{ q: query.trim() }}
            >
              <SearchResults
                query={query}
                active={open}
                preview
                command
                onSelect={() => setOpen(false)}
              />
              {query.trim().length >= 2 && (
                <div className="mt-1 border-t border-border pt-1">
                  <Command.Item
                    asChild
                    value={`ver todos os resultados ${query}`}
                    className="w-full min-w-0 cursor-pointer rounded-lg px-3 py-2 text-left font-semibold text-primary data-[selected=true]:bg-accent/60"
                    onSelect={() => setOpen(false)}
                  >
                    <Link
                      className="block w-full min-w-0 whitespace-normal break-words leading-snug"
                      to="/busca"
                      search={{ q: query.trim() }}
                    >
                      Ver todos os resultados para “{query.trim()}”
                    </Link>
                  </Command.Item>
                </div>
              )}
            </NavigationContextScope>
          </Command.List>
        )}
      </Command>
    </div>
  )
}
export function UniversalSearchPage({
  search,
  onSearchChange,
}: {
  search: SearchState
  onSearchChange: (next: SearchState, replace?: boolean) => void
}) {
  const query = search.q ?? ''
  return (
    <PageContainer>
      <PageHeader
        title="Buscar no POMI"
        description="Disciplinas, cursos, professores, comunidade e seus conteúdos em um só lugar."
      />
      <div className="mb-6">
        <label className="sr-only" htmlFor="search-page-query">
          Código, nome ou título
        </label>
        <Input
          id="search-page-query"
          type="search"
          maxLength={120}
          value={query}
          onChange={(event) =>
            onSearchChange({ q: event.target.value || undefined }, true)
          }
          placeholder="Código, nome ou título"
        />
      </div>
      <SearchResults query={query} active />
    </PageContainer>
  )
}
