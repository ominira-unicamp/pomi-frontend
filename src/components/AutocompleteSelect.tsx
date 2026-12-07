import { Command } from 'cmdk'
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'

export type AutocompleteOption = Readonly<{ value: string; label: string }>

type AutocompleteSelectProps = Readonly<{
  ariaLabel: string
  ariaDescribedBy?: string
  alwaysOpen?: boolean
  disabled?: boolean
  emptyLabel?: string
  fitContainer?: boolean
  listPlacement?: 'auto' | 'overlay'
  onValueChange: (value: string) => void
  options: ReadonlyArray<AutocompleteOption>
  placeholder?: string
  value: string
}>

const optionHeight = 40
const viewportHeight = 224
const overscan = 4
const listChromeHeight = 10

function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('pt-BR')
}

export const AutocompleteSelect = memo(function AutocompleteSelect({
  ariaLabel,
  ariaDescribedBy,
  alwaysOpen = false,
  disabled,
  emptyLabel,
  fitContainer = false,
  listPlacement = 'auto',
  onValueChange,
  options,
  placeholder,
  value,
}: AutocompleteSelectProps) {
  const listId = useId()
  const selected = options.find((option) => option.value === value)
  const [query, setQuery] = useState(alwaysOpen ? '' : (selected?.label ?? ''))
  const [open, setOpen] = useState(alwaysOpen)
  const [scrollTop, setScrollTop] = useState(0)
  const [openAbove, setOpenAbove] = useState(false)
  const [availableListHeight, setAvailableListHeight] = useState(
    viewportHeight + listChromeHeight,
  )
  const anchorRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const insideDialog = Boolean(anchorRef.current?.closest('[role="dialog"]'))
  const indexedOptions = useMemo(
    () =>
      options.map((option) => ({
        option,
        searchText: normalizeSearchText(String(option.label)),
      })),
    [options],
  )

  useEffect(() => {
    if (!alwaysOpen) setQuery(selected?.label ?? '')
  }, [alwaysOpen, selected?.label])

  const select = (option?: AutocompleteOption) => {
    if (!option) {
      setQuery('')
      onValueChange('')
      if (!alwaysOpen) setOpen(false)
      return
    }
    setQuery(alwaysOpen ? '' : option.label)
    onValueChange(option.value)
    if (!alwaysOpen) setOpen(false)
  }
  const normalizedQuery = normalizeSearchText(query.trim())
  const visibleOptions = useMemo(
    () =>
      indexedOptions
        .filter(
          ({ searchText }) =>
            !normalizedQuery || searchText.includes(normalizedQuery),
        )
        .map(({ option }) => option),
    [indexedOptions, normalizedQuery],
  )
  const optionListOffset = emptyLabel ? optionHeight : 0
  const optionScrollTop = Math.max(0, scrollTop - optionListOffset)
  const visibleCount = Math.ceil(viewportHeight / optionHeight)
  const firstOptionIndex = Math.max(
    0,
    Math.floor(optionScrollTop / optionHeight) - overscan,
  )
  const lastOptionIndex = Math.min(
    visibleOptions.length,
    firstOptionIndex + visibleCount + overscan * 2,
  )
  const renderedOptions = visibleOptions.slice(
    firstOptionIndex,
    lastOptionIndex,
  )
  useEffect(() => {
    setScrollTop(0)
    if (listRef.current) listRef.current.scrollTop = 0
  }, [normalizedQuery])

  return (
    <Command
      ref={anchorRef}
      label={ariaLabel}
      shouldFilter={false}
      loop
      className="relative"
    >
      <Command.Input
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open}
        value={query}
        disabled={disabled}
        placeholder={placeholder ?? emptyLabel}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        className="pomi-focus h-10 w-full rounded-md border-2 border-input bg-background px-3 py-2 text-sm font-medium text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
        onFocus={() => {
          if (listPlacement === 'overlay' && anchorRef.current) {
            const anchor = anchorRef.current.getBoundingClientRect()
            const dialog = anchorRef.current
              .closest('[role="dialog"]')
              ?.getBoundingClientRect()
            const below =
              Math.min(
                window.innerHeight,
                dialog?.bottom ?? window.innerHeight,
              ) -
              anchor.bottom -
              8
            const above = anchor.top - Math.max(0, dialog?.top ?? 0) - 8
            const placeAbove =
              below < viewportHeight + listChromeHeight && above > below
            setOpenAbove(placeAbove)
            setAvailableListHeight(
              Math.max(
                optionHeight + listChromeHeight,
                placeAbove ? above : below,
              ),
            )
          }
          setQuery('')
          setOpen(true)
        }}
        onValueChange={(nextQuery) => {
          setQuery(nextQuery)
          setOpen(true)
          if (!nextQuery && !alwaysOpen) onValueChange('')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !alwaysOpen) setOpen(false)
          if (event.key === 'Enter' && visibleOptions.length === 1) {
            event.preventDefault()
            select(visibleOptions[0])
          }
        }}
        onBlur={() => {
          if (!alwaysOpen) {
            setQuery(selected?.label ?? '')
            setOpen(false)
          }
        }}
      />
      {open && !disabled && (
        <Command.List
          ref={listRef}
          id={listId}
          label={`Opções de ${ariaLabel}`}
          className={`${alwaysOpen || (insideDialog && listPlacement === 'auto') ? 'relative w-full' : fitContainer ? 'absolute w-full' : 'absolute w-max min-w-full'} ${listPlacement === 'overlay' && openAbove ? 'bottom-full mb-1' : 'mt-1'} z-50 overflow-y-auto rounded-md border-2 border-strong-border bg-popover p-1 text-popover-foreground shadow-lg`}
          style={{
            height: Math.min(
              viewportHeight + listChromeHeight,
              availableListHeight,
              listChromeHeight +
                optionListOffset +
                Math.max(visibleOptions.length, 1) * optionHeight,
            ),
          }}
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        >
          {emptyLabel && (
            <Command.Item
              value="__empty__"
              className="pomi-focus block h-10 w-full whitespace-nowrap rounded-sm px-3 py-2 text-left text-sm font-semibold data-[selected=true]:bg-accent"
              onMouseDown={(event) => event.preventDefault()}
              onSelect={() => select()}
            >
              {emptyLabel}
            </Command.Item>
          )}
          <div
            style={{
              height: visibleOptions.length * optionHeight,
              position: 'relative',
            }}
          >
            {renderedOptions.map((option, index) => (
              <Command.Item
                key={option.value}
                value={option.value}
                title={fitContainer ? option.label : undefined}
                className={`${fitContainer ? 'truncate' : ''} pomi-focus absolute h-10 w-full whitespace-nowrap rounded-sm px-3 py-2 text-left text-sm font-semibold hover:bg-accent data-[selected=true]:bg-accent`}
                style={{ top: (firstOptionIndex + index) * optionHeight }}
                onMouseDown={(event) => event.preventDefault()}
                onSelect={() => select(option)}
              >
                {option.label}
              </Command.Item>
            ))}
          </div>
          {!visibleOptions.length && (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              Nenhuma opção encontrada.
            </p>
          )}
        </Command.List>
      )}
    </Command>
  )
})
