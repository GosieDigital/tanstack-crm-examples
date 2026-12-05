import { useAsyncOptions } from "@ui-sdk/react/async-options"
import { useServerFn } from "@tanstack/react-start"

import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxControl,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxStatus,
  ComboboxTrigger,
} from "@/components/ui/combobox"
import { Field, FieldError } from "@/components/ui/field"
import { searchCompanyOptions } from "@/server/companies.functions"
import { searchContactOptions } from "@/server/contacts.functions"

/** A record the picker can select: its id and display name. */
export interface RecordOption {
  value: string
  label: string
}

const KINDS = {
  company: { search: searchCompanyOptions, one: "company", many: "companies" },
  contact: { search: searchContactOptions, one: "contact", many: "contacts" },
} as const

/**
 * Async record picker (UI SDK combobox, ADR-0006). Searches companies or
 * contacts on the server as the user types (at most 20 results), so it works
 * for any number of records. The selected record comes in as `{ value,
 * label }`, so its name renders in the server HTML before any search runs.
 */
export function RecordCombobox({
  id,
  kind,
  label,
  name,
  value,
  onValueChange,
  disabledValues,
  disabledHint,
  error,
  placeholder,
}: {
  id: string
  kind: keyof typeof KINDS
  label: string
  /** Submits the selected id under this name. */
  name?: string
  value: RecordOption | null
  onValueChange: (value: RecordOption | null) => void
  /** Ids shown but not selectable, such as contacts already linked. */
  disabledValues?: ReadonlySet<string>
  disabledHint?: string
  error?: string
  placeholder?: string
}) {
  const { search, one, many } = KINDS[kind]
  const searchFn = useServerFn(search)
  const options = useAsyncOptions<RecordOption>(
    (q, { signal }) => searchFn({ data: { q: q || undefined }, signal }),
    { immediate: true }
  )
  const items = options.items
  const errorId = `${id}-error`

  const labelOf = (v: string) =>
    v === value?.value
      ? value.label
      : (items.find((item) => item.value === v)?.label ?? "")

  return (
    <Field data-invalid={Boolean(error) || undefined}>
      {/* The popup renders in place; this wrapper keeps the Field's
          child selectors (`*:w-full`) off it. */}
      <div className="flex flex-col gap-3">
        <Combobox
          name={name}
          items={items}
          filter={false}
          status={options.status}
          autoHighlight
          // An outside press only closes the list (it does not reach what is
          // under it), as in a native select.
          modal="pointer"
          value={value?.value ?? null}
          itemToLabel={labelOf}
          onValueChange={(next) =>
            onValueChange(
              typeof next === "string"
                ? { value: next, label: labelOf(next) }
                : null
            )
          }
          onQueryChange={(query, details) => {
            if (details.composing) return
            if (
              details.reason === "input-change" ||
              details.reason === "clear-press"
            )
              options.setQuery(query)
          }}
          onOpenChange={(open, details) => {
            // Opening from the button or arrow keys lists the newest records.
            if (open && details.reason !== "input-change") options.setQuery("")
          }}
        >
          {/* Names both the input and the list. */}
          <ComboboxLabel>{label}</ComboboxLabel>
          <ComboboxControl>
            <ComboboxInput
              id={id}
              placeholder={placeholder ?? `Search ${many}…`}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? errorId : undefined}
            />
            <ComboboxClear aria-label={`Clear ${one}`} />
            <ComboboxTrigger aria-label={`Show ${many}`} />
          </ComboboxControl>
          <ComboboxContent>
            <ComboboxStatus>
              {(state) =>
                state.status === "error"
                  ? `Couldn't load ${many}. Type to try again.`
                  : state.loading
                    ? "Searching…"
                    : null
              }
            </ComboboxStatus>
            <ComboboxEmpty>
              {(state) =>
                state.empty && !state.loading && options.status !== "error"
                  ? state.query
                    ? `No ${many} match “${state.query}”.`
                    : `No ${many} yet.`
                  : null
              }
            </ComboboxEmpty>
            <ComboboxList>
              {(state) =>
                // After a failed search, show only the error: the old
                // results no longer match the query.
                options.status === "error"
                  ? null
                  : (state.items as RecordOption[]).map((item) => {
                      const disabled = disabledValues?.has(item.value) ?? false
                      return (
                        <ComboboxItem
                          key={item.value}
                          value={item.value}
                          label={item.label}
                          disabled={disabled}
                        >
                          {item.label}
                          {disabled && disabledHint && (
                            <span className="ml-2 text-xs text-muted-foreground">
                              {disabledHint}
                            </span>
                          )}
                        </ComboboxItem>
                      )
                    })
              }
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </Field>
  )
}
