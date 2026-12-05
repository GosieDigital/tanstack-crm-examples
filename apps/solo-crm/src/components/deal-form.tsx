import { useState } from "react"
import { useHydrated } from "@tanstack/react-router"

import { TextField } from "@/components/contact-form"
import {
  fieldErrors,
  formValues,
  focusFirstInvalid,
} from "@/components/form-utils"
import { SelectField } from "@/components/select-field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { DEAL_STAGES } from "@/lib/crm-config"
import { DEAL_CURRENCIES, dealFormSchema } from "@/lib/schemas"
import type { DealFormValues } from "@/lib/schemas"

const NO_COMPANY = "__none__"

/**
 * Create/edit form for a deal (validated with the server's schema). The
 * stage is chosen only when creating: later moves go through the deal page,
 * where the CRM checks each transition.
 */
export function DealForm({
  defaultValues = {},
  companies,
  showStage,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  defaultValues?: Partial<DealFormValues>
  companies: Array<{ id: string; name: string }>
  showStage: boolean
  submitLabel: string
  onSubmit: (values: DealFormValues) => Promise<void>
  onCancel: () => void
}) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [companyId, setCompanyId] = useState(
    defaultValues.companyId || NO_COMPANY
  )
  const [currency, setCurrency] = useState<string>(
    defaultValues.currency ?? "USD"
  )
  const [stage, setStage] = useState<string>(
    defaultValues.stage ?? DEAL_STAGES[0].id
  )
  const hydrated = useHydrated()

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = {
      ...formValues(event.currentTarget),
      companyId: companyId === NO_COMPANY ? "" : companyId,
      currency,
      ...(showStage ? { stage } : {}),
    }
    const parsed = dealFormSchema.safeParse(values)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      focusFirstInvalid(form)
      return
    }
    setErrors({})
    setFormError(null)
    setPending(true)
    try {
      await onSubmit(values as DealFormValues)
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not save the deal."
      )
      focusFirstInvalid(form)
      setPending(false)
    }
  }

  const companyItems = [
    { value: NO_COMPANY, label: "No company" },
    ...companies.map((c) => ({ value: c.id, label: c.name })),
  ]

  return (
    <form
      method="post"
      onSubmit={handleSubmit}
      noValidate
      className="max-w-2xl"
    >
      <FieldGroup>
        {formError && (
          <Alert
            variant="destructive"
            role="alert"
            tabIndex={-1}
            data-form-error
          >
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <TextField
          name="name"
          label="Name"
          required
          defaultValue={defaultValues.name}
          error={errors.name}
          maxLength={200}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="amount"
            label="Amount"
            inputMode="decimal"
            placeholder="1200.00"
            defaultValue={defaultValues.amount}
            error={errors.amount}
          />
          <SelectField
            id="currency"
            label="Currency"
            items={DEAL_CURRENCIES.map((c) => ({ value: c, label: c }))}
            value={currency}
            onValueChange={setCurrency}
            error={errors.currency}
          />
          <TextField
            name="expectedCloseDate"
            label="Expected close date"
            type="date"
            defaultValue={defaultValues.expectedCloseDate}
            error={errors.expectedCloseDate}
          />
          <SelectField
            id="companyId"
            label="Company"
            items={companyItems}
            value={companyId}
            onValueChange={setCompanyId}
            error={errors.companyId}
          />
          {showStage && (
            <SelectField
              id="stage"
              label="Stage"
              items={DEAL_STAGES.map((s) => ({ value: s.id, label: s.label }))}
              value={stage}
              onValueChange={setStage}
              error={errors.stage}
            />
          )}
        </div>
        <Field data-invalid={Boolean(errors.description) || undefined}>
          <FieldLabel htmlFor="description">Description</FieldLabel>
          <Textarea
            id="description"
            aria-invalid={Boolean(errors.description) || undefined}
            name="description"
            rows={4}
            defaultValue={defaultValues.description}
          />
          {errors.description && <FieldError>{errors.description}</FieldError>}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" disabled={!hydrated || pending}>
            {pending && <Spinner />}
            {submitLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
