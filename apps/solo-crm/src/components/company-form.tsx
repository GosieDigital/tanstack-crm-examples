import { useState } from "react"
import { useHydrated } from "@tanstack/react-router"

import { TextField } from "@/components/contact-form"
import {
  fieldErrors,
  formValues,
  focusFirstInvalid,
} from "@/components/form-utils"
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
import { companyFormSchema } from "@/lib/schemas"
import type { CompanyFormValues } from "@/lib/schemas"

/** Create/edit form for a company (validated with the server's schema). */
export function CompanyForm({
  defaultValues = {},
  submitLabel,
  onSubmit,
  onCancel,
}: {
  defaultValues?: Partial<CompanyFormValues>
  submitLabel: string
  onSubmit: (values: CompanyFormValues) => Promise<void>
  onCancel: () => void
}) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const hydrated = useHydrated()

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = formValues(event.currentTarget)
    const parsed = companyFormSchema.safeParse(values)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      focusFirstInvalid(form)
      return
    }
    setErrors({})
    setFormError(null)
    setPending(true)
    try {
      await onSubmit(values as CompanyFormValues)
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not save the company."
      )
      focusFirstInvalid(form)
      setPending(false)
    }
  }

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
            name="domain"
            label="Domain"
            placeholder="example.com"
            defaultValue={defaultValues.domain}
            error={errors.domain}
          />
          <TextField
            name="website"
            label="Website"
            type="url"
            placeholder="https://example.com"
            defaultValue={defaultValues.website}
            error={errors.website}
          />
          <TextField
            name="industry"
            label="Industry"
            defaultValue={defaultValues.industry}
            error={errors.industry}
          />
          <TextField
            name="phone"
            label="Phone"
            type="tel"
            defaultValue={defaultValues.phone}
            error={errors.phone}
          />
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
