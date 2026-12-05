import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/** A labelled Base UI select with an optional error message. */
export function SelectField({
  id,
  label,
  items,
  value,
  onValueChange,
  error,
}: {
  id: string
  label: string
  items: ReadonlyArray<{ value: string; label: string }>
  value: string
  onValueChange: (value: string) => void
  error?: string
}) {
  return (
    <Field data-invalid={Boolean(error) || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => next !== null && onValueChange(next)}
      >
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={Boolean(error) || undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}
