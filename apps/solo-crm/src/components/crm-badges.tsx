import {
  RiCalendarEventLine,
  RiMailLine,
  RiPhoneLine,
  RiTaskLine,
} from "@remixicon/react"

import { Badge } from "@/components/ui/badge"
import { contactStageLabel } from "@/lib/crm-config"
import type { ContactStage } from "@/lib/crm-config"

const stageVariant: Record<ContactStage, "default" | "secondary" | "outline"> = {
  lead: "outline",
  prospect: "secondary",
  customer: "default",
  inactive: "outline",
}

export function StageBadge({ stage }: { stage: ContactStage }) {
  return (
    <Badge variant={stageVariant[stage]} className={stage === "inactive" ? "text-muted-foreground" : undefined}>
      {contactStageLabel(stage)}
    </Badge>
  )
}

const ACTIVITY_ICONS = {
  call: RiPhoneLine,
  meeting: RiCalendarEventLine,
  email: RiMailLine,
  task: RiTaskLine,
} as const

export function ActivityIcon({ type }: { type: keyof typeof ACTIVITY_ICONS }) {
  const Icon = ACTIVITY_ICONS[type]
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground"
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  )
}

export function TaskStatusBadge({
  status,
  dueAt,
}: {
  status: "open" | "completed" | "cancelled" | null | undefined
  dueAt?: Date | string | null
}) {
  if (!status) return null
  if (status === "completed") return <Badge variant="secondary">Completed</Badge>
  if (status === "cancelled") return <Badge variant="outline">Cancelled</Badge>
  const overdue = dueAt ? new Date(dueAt).getTime() < Date.now() : false
  return overdue ? <Badge variant="destructive">Overdue</Badge> : <Badge variant="outline">Open</Badge>
}
