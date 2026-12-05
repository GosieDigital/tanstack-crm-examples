import { useState } from "react"
import { useHydrated } from "@tanstack/react-router"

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
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { CONTACT_STAGES } from "@/lib/crm-config"
import type { ContactStage } from "@/lib/crm-config"
import { contactFormSchema } from "@/lib/schemas"
import type { ContactFormValues } from "@/lib/schemas"

const NO_COMPANY = "__none__"

export interface ContactFormProps {
  defaultValues?: Partial<ContactFormValues>
  companies: Array<{ id: string; name: string }>
  submitLabel: string
  onSubmit: (values: ContactFormValues) => Promise<void>
  onCancel: () => void
}

/**
 * Create/edit form for a contact. Validates with the same schema the server
 * uses, then hands the raw values to `onSubmit` (the server validates again).
 */
export function ContactForm({
  defaultValues = {},
  companies,
  submitLabel,
  onSubmit,
  onCancel,
}: ContactFormProps) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const hydrated = useHydrated()
  const [stage, setStage] = useState<ContactStage>(
    defaultValues.lifecycleStage ?? "lead"
  )
  const [companyId, setCompanyId] = useState(
    defaultValues.companyId || NO_COMPANY
  )

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = {
      ...formValues(event.currentTarget),
      lifecycleStage: stage,
      companyId: companyId === NO_COMPANY ? "" : companyId,
    }
    const parsed = contactFormSchema.safeParse(values)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      focusFirstInvalid(form)
      return
    }
    setErrors({})
    setFormError(null)
    setPending(true)
    try {
      await onSubmit(values)
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not save the contact."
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
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="firstName"
            label="First name"
            autoComplete="off"
            defaultValue={defaultValues.firstName}
            error={errors.firstName}
          />
          <TextField
            name="lastName"
            label="Last name"
            autoComplete="off"
            defaultValue={defaultValues.lastName}
            error={errors.lastName}
          />
          <TextField
            name="email"
            label="Email"
            type="email"
            autoComplete="off"
            defaultValue={defaultValues.email}
            error={errors.email}
          />
          <TextField
            name="phone"
            label="Phone"
            type="tel"
            autoComplete="off"
            defaultValue={defaultValues.phone}
            error={errors.phone}
          />
          <TextField
            name="jobTitle"
            label="Job title"
            defaultValue={defaultValues.jobTitle}
            error={errors.jobTitle}
          />
          <Field data-invalid={Boolean(errors.companyId) || undefined}>
            <FieldLabel htmlFor="companyId">Company</FieldLabel>
            <Select
              items={companyItems}
              value={companyId}
              onValueChange={(value) => setCompanyId(value ?? NO_COMPANY)}
            >
              <SelectTrigger id="companyId" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {companyItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.companyId && <FieldError>{errors.companyId}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="lifecycleStage">Lifecycle stage</FieldLabel>
            <Select
              items={CONTACT_STAGES.map((s) => ({
                value: s.id,
                label: s.label,
              }))}
              value={stage}
              onValueChange={(value) => value && setStage(value)}
            >
              <SelectTrigger id="lifecycleStage" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTACT_STAGES.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field data-invalid={Boolean(errors.description) || undefined}>
          <FieldLabel htmlFor="description">Description</FieldLabel>
          <Textarea
            id="description"
            name="description"
            rows={4}
            defaultValue={defaultValues.description}
            aria-invalid={Boolean(errors.description) || undefined}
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

export function TextField({
  name,
  label,
  error,
  ...props
}: { name: string; label: string; error?: string } & React.ComponentProps<
  typeof Input
>) {
  const errorId = `${name}-error`
  return (
    <Field data-invalid={Boolean(error) || undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name}
        name={name}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
      />
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </Field>
  )
}

/** Converts a stored contact into form default values. */
export function contactToFormValues(contact: {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  phone?: string | null
  jobTitle?: string | null
  description?: string | null
  companyId?: string | null
  lifecycleStage: ContactStage
}): ContactFormValues {
  return {
    firstName: contact.firstName ?? "",
    lastName: contact.lastName ?? "",
    email: contact.email ?? "",
    phone: contact.phone ?? "",
    jobTitle: contact.jobTitle ?? "",
    description: contact.description ?? "",
    companyId: contact.companyId ?? "",
    lifecycleStage: contact.lifecycleStage,
  }
}
