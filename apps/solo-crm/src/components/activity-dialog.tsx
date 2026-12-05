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
import { RecordCombobox } from "@/components/record-combobox"
import type { RecordOption } from "@/components/record-combobox"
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

/**
 * "Log activity" dialog. Linked to a contact or company when opened from
 * their page; elsewhere (`pickCompany`) the user may pick a company.
 */
export function ActivityDialog({
  contactId,
  companyId,
  pickCompany = false,
}: {
  contactId?: string
  companyId?: string
  pickCompany?: boolean
}) {
  const router = useRouter()
  const create = useServerFn(createActivity)
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<ActivityType>("call")
  const [pickedCompany, setPickedCompany] = useState<RecordOption | null>(null)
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
      companyId: companyId ?? pickedCompany?.value ?? "",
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
      setPickedCompany(null)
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
            {pickCompany && !contactId && !companyId && (
              <RecordCombobox
                id="activity-company"
                kind="company"
                label="Company"
                value={pickedCompany}
                onValueChange={setPickedCompany}
              />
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
