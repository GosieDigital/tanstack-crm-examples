import { useState } from "react"
import { useHydrated, useRouter } from "@tanstack/react-router"
import { useServerFn } from "@tanstack/react-start"
import { RiAddLine } from "@remixicon/react"
import { toast } from "sonner"

import { TextField } from "@/components/contact-form"
import {
  fieldErrors,
  formValues,
  focusFirstInvalid,
} from "@/components/form-utils"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { toDateTimeInput } from "@/lib/format"
import { ACTIVITY_TYPES, activityFormSchema } from "@/lib/schemas"
import type { ActivityType } from "@/lib/schemas"
import { createActivity } from "@/server/activities.functions"

const NO_COMPANY = "__none__"

/**
 * "Log activity" dialog. Linked to a contact or company when opened from
 * their page; on the activities page the user may pick a company.
 */
export function ActivityDialog({
  contactId,
  companyId,
  companies,
}: {
  contactId?: string
  companyId?: string
  companies?: Array<{ id: string; name: string }>
}) {
  const router = useRouter()
  const create = useServerFn(createActivity)
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<ActivityType>("call")
  const [pickedCompany, setPickedCompany] = useState(NO_COMPANY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const hydrated = useHydrated()
  // Computed when the dialog opens, so SSR and hydration render the same markup.
  const [now, setNow] = useState("")

  function onOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      setNow(toDateTimeInput(new Date()))
      setErrors({})
      setFormError(null)
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = {
      ...formValues(event.currentTarget),
      type,
      contactId: contactId ?? "",
      companyId:
        companyId ?? (pickedCompany === NO_COMPANY ? "" : pickedCompany),
    }
    const parsed = activityFormSchema.safeParse(values)
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error))
      focusFirstInvalid(form)
      return
    }
    setPending(true)
    setFormError(null)
    try {
      await create({ data: parsed.data })
      toast.success(type === "task" ? "Task created" : "Activity logged")
      setOpen(false)
      setPickedCompany(NO_COMPANY)
      await router.invalidate()
    } catch (e) {
      setFormError(
        e instanceof Error ? e.message : "Could not save the activity."
      )
      focusFirstInvalid(form)
    } finally {
      setPending(false)
    }
  }

  const companyItems = companies
    ? [
        { value: NO_COMPANY, label: "No company" },
        ...companies.map((c) => ({ value: c.id, label: c.name })),
      ]
    : []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button size="sm" disabled={!hydrated} />}>
        <RiAddLine />
        Log activity
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form method="post" onSubmit={onSubmit} noValidate>
          <DialogHeader>
            <DialogTitle>Log activity</DialogTitle>
            <DialogDescription>
              Record a call, meeting or email, or create a task.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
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
            <Field>
              <FieldLabel htmlFor="activity-type">Type</FieldLabel>
              <Select
                items={ACTIVITY_TYPES.map((t) => ({
                  value: t.id,
                  label: t.label,
                }))}
                value={type}
                onValueChange={(value) => value && setType(value)}
              >
                <SelectTrigger id="activity-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_TYPES.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <TextField
              name="title"
              label="Title"
              placeholder={type === "task" ? "Send the proposal" : "Intro call"}
              error={errors.title}
              maxLength={200}
            />
            <Field data-invalid={Boolean(errors.description) || undefined}>
              <FieldLabel htmlFor="activity-description">Details</FieldLabel>
              <Textarea
                id="activity-description"
                aria-invalid={Boolean(errors.description) || undefined}
                name="description"
                rows={3}
                maxLength={2000}
              />
              {errors.description && (
                <FieldError>{errors.description}</FieldError>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                key={`occurred-${now}`}
                name="occurredAt"
                label={type === "task" ? "Created (UTC)" : "When (UTC)"}
                type="datetime-local"
                defaultValue={now}
                error={errors.occurredAt}
              />
              {type === "task" && (
                <TextField
                  name="dueAt"
                  label="Due (UTC)"
                  type="datetime-local"
                  error={errors.dueAt}
                />
              )}
            </div>
            {companies && !contactId && !companyId && (
              <Field>
                <FieldLabel htmlFor="activity-company">Company</FieldLabel>
                <Select
                  items={companyItems}
                  value={pickedCompany}
                  onValueChange={(value) =>
                    setPickedCompany(value ?? NO_COMPANY)
                  }
                >
                  <SelectTrigger id="activity-company" className="w-full">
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
              </Field>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
