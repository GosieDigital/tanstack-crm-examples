/**
 * CRM configuration shared by server and client.
 *
 * Client-safe: only plain data and type-only imports. The server passes
 * `lifecycleModels` to `crm()`; the UI reads the same stage list for labels
 * and select options, so both always agree.
 */
import type { ContactStageOf } from "@gosiedigital/better-auth-crm"

export const lifecycleModels = {
  contact: {
    label: "Contact lifecycle",
    stages: [
      { id: "lead", label: "Lead" },
      { id: "prospect", label: "Prospect" },
      { id: "customer", label: "Customer" },
      { id: "inactive", label: "Inactive" },
    ],
    defaultStage: "lead",
  },
} as const

export type LifecycleModels = typeof lifecycleModels
export type ContactStage = ContactStageOf<LifecycleModels>

export const CONTACT_STAGES: ReadonlyArray<{ id: ContactStage; label: string }> =
  lifecycleModels.contact.stages

export function contactStageLabel(stage: string | null | undefined): string {
  return CONTACT_STAGES.find((s) => s.id === stage)?.label ?? "—"
}

/** Modules enabled on the server (`crm({...})`); mirrored by `crmClient`. */
export const crmModules = {
  companies: true,
  activities: true,
  notes: true,
} as const
