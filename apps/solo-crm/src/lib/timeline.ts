import { contactStageLabel, dealStageLabel } from "./crm-config"

/**
 * Turns a CRM timeline entry into one readable line. The CRM writes these
 * entries itself (`crm.*` types); values are never copied into them, only
 * field names and ids, so the text names what changed, not the new values.
 */
export function describeTimelineEntry(
  type: string,
  properties: Record<string, unknown> | null | undefined
): string {
  const p = properties ?? {}
  const str = (key: string) => (typeof p[key] === "string" ? p[key] : null)
  const fields = Array.isArray(p.fields)
    ? p.fields.filter((f): f is string => typeof f === "string")
    : []
  const stageLabel = (stage: string | null) =>
    !stage
      ? "none"
      : str("model") === "contact"
        ? contactStageLabel(stage)
        : dealStageLabel(stage)

  switch (type) {
    case "crm.contact.created":
      return "Contact created"
    case "crm.company.created":
      return "Company created"
    case "crm.deal.created":
      return `Deal created in ${dealStageLabel(str("stage"))}`
    case "crm.contact.updated":
    case "crm.company.updated":
    case "crm.deal.updated":
      return fields.length
        ? `Updated ${fields.map(humanizeField).join(", ")}`
        : "Updated"
    case "crm.lifecycle.stage_changed":
      return `Stage changed from ${stageLabel(str("from"))} to ${stageLabel(str("to"))}`
    case "crm.contact.company_changed":
    case "crm.deal.company_changed":
      return str("to")
        ? str("from")
          ? "Moved to another company"
          : "Linked to a company"
        : "Removed from its company"
    case "crm.deal.contact_linked":
      return "Contact linked"
    case "crm.deal.contact_unlinked":
      return "Contact unlinked"
    case "crm.deal.won":
      return "Deal won"
    case "crm.deal.lost":
      return "Deal lost"
    case "crm.contact.owner_changed":
    case "crm.company.owner_changed":
    case "crm.deal.owner_changed":
      return "Owner changed"
    default:
      return humanizeField(type.replace(/^crm\./, "").replaceAll(".", " "))
  }
}

const FIELD_LABELS: Record<string, string> = {
  firstName: "first name",
  lastName: "last name",
  jobTitle: "job title",
  companyId: "company",
  expectedCloseDate: "expected close date",
  lifecycleStage: "stage",
}

function humanizeField(field: string): string {
  return (
    FIELD_LABELS[field] ??
    field
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replaceAll("_", " ")
      .toLowerCase()
  )
}
