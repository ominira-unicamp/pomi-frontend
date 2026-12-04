import { useContext } from 'react'

import { InlineSelect } from '@/components/patterns/InlineSelect'
import { ModalContext } from '@/components/ui/modal-context'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function ContextualSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder,
  describedBy,
}: {
  id?: string
  label: string
  value: string
  options: ReadonlyArray<Readonly<{ value: string; label: string }>>
  onChange: (value: string) => void
  disabled?: boolean
  placeholder?: string
  describedBy?: string
}) {
  const insideModal = useContext(ModalContext)
  if (insideModal)
    return (
      <InlineSelect
        id={id}
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        describedBy={describedBy}
      />
    )
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} aria-describedby={describedBy}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
