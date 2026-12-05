/**
 * CRM configuration shared by server and client.
 *
 * Client-safe: only plain data and type-only imports. The server passes
 * `lifecycleModels` to `crm()`; the UI reads the same stage lists for labels
 * and select options, so both always agree. Stage rules (which moves are
 * allowed) are enforced by the CRM package; the UI shows its errors.
 */
import type { ContactStageOf, DealStageOf } from "@gosiedigital/better-auth-crm"

export const lifecycleModels = {
  contact: {
    label: "Contact lifecycle",
    stages: [
      { id: "lead", label: "Lead" },
      { id: "prospect", label: "Prospect" },
      { id: "customer", label: "Customer" },
      { id: "churned", label: "Churned" },
    ],
    defaultStage: "lead",
  },
  // The only deal pipeline. Won and lost are final outcome stages: the
  // package derives `deal.status` from them and refuses to move a closed deal.
  sales: {
    label: "Sales pipeline",
    stages: [
      { id: "qualification", label: "Qualification" },
      { id: "proposal", label: "Proposal" },
      { id: "negotiation", label: "Negotiation" },
      { id: "won", label: "Won", outcome: "won", final: true },
      { id: "lost", label: "Lost", outcome: "lost", final: true },
    ],
    defaultStage: "qualification",
  },
} as const

export type LifecycleModels = typeof lifecycleModels
export type ContactStage = ContactStageOf<LifecycleModels>
export type DealStage = DealStageOf<LifecycleModels>

export const CONTACT_STAGES: ReadonlyArray<{
  id: ContactStage
  label: string
}> = lifecycleModels.contact.stages
export const DEAL_STAGES: ReadonlyArray<{ id: DealStage; label: string }> =
  lifecycleModels.sales.stages

export function contactStageLabel(stage: string | null | undefined): string {
  return CONTACT_STAGES.find((s) => s.id === stage)?.label ?? "—"
}

export function dealStageLabel(stage: string | null | undefined): string {
  return DEAL_STAGES.find((s) => s.id === stage)?.label ?? "—"
}

/** Modules enabled on the server (`crm({...})`). Contacts are always on. */
export const crmModules = {
  companies: true,
  deals: true,
  activities: true,
  notes: true,
  tags: true,
} as const
