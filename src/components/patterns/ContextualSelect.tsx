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
