import type { AnyFilterDefinition } from './filterTypes'

import { SearchableMultiSelect } from '@/components/patterns/SearchableMultiSelect'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InlineSelect } from '@/components/patterns/InlineSelect'

export function StandardFilterEditor<TState>({
  definition,
  state,
  onChange,
}: {
  definition: AnyFilterDefinition<TState>
  state: TState
  onChange: (state: TState) => void
}) {
  const value = definition.read(state)
  const update = (next: unknown) => onChange(definition.update(state, next))
  const clear = () => onChange(definition.clear(state))
  const editor = definition.editor

  if (editor.type === 'custom')
    return editor.render({ value, onChange: update, onClear: clear })

  if (editor.type === 'boolean')
    return (
      <Button
        type="button"
        variant={value ? 'default' : 'outline'}
        onClick={() => update(!value)}
      >
        {value ? 'Ativado' : 'Desativado'}
      </Button>
    )

  if (editor.type === 'select')
    return (
      <InlineSelect
        alwaysOpen
        label={definition.label}
        value={value === undefined || value === '' ? '__all' : String(value)}
        onChange={(next) =>
          update(
            next === '__all'
              ? undefined
              : editor.options.find((option) => String(option.value) === next)
                  ?.value,
          )
        }
        options={[
          { value: '__all', label: 'Qualquer' },
          ...editor.options.map((option) => ({
            value: String(option.value),
            label: option.label,
          })),
        ]}
      />
    )

  if (editor.type === 'multiSelect')
    return (
      <SearchableMultiSelect
        inline
        label={definition.label}
        options={editor.options}
        selected={Array.isArray(value) ? value : []}
        onChange={update}
      />
    )

  const range = (value ?? {}) as { minimum?: string; maximum?: string }
  return (
    <div className="grid grid-cols-2 gap-2">
      {[
        ['minimum', editor.minimumLabel ?? 'A partir de'],
        ['maximum', editor.maximumLabel ?? 'Até'],
      ].map(([key, label]) => (
        <div key={key} className="text-xs font-bold">
          {label}
          {editor.options ? (
            <InlineSelect
              label={label}
              value={range[key as keyof typeof range] ?? ''}
              onChange={(next) => update({ ...range, [key]: next })}
              options={[
                { value: '', label: 'Qualquer' },
                ...editor.options.map((option) => ({
                  value: String(option.value),
                  label: option.label,
                })),
              ]}
            />
          ) : (
            <Input
              className="mt-1"
              type={editor.inputType}
              value={range[key as keyof typeof range] ?? ''}
              onChange={(event) =>
                update({ ...range, [key]: event.target.value })
              }
            />
          )}
        </div>
      ))}
    </div>
  )
}
