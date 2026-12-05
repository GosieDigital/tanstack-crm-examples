import { Link } from "@tanstack/react-router"
import { RiAddLine } from "@remixicon/react"
import type { CrmDeal } from "@gosiedigital/better-auth-crm"

import { ButtonLink } from "@/components/button-link"
import { DealStageBadge } from "@/components/crm-badges"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { DealStage } from "@/lib/crm-config"
import { formatMoney } from "@/lib/format"

/** Deals of a contact or company, with a shortcut to create a linked deal. */
export function RelatedDeals({
  deals,
  description,
  newDealSearch,
}: {
  deals: CrmDeal[]
  description: string
  newDealSearch: { contactId?: string; companyId?: string }
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Deals</CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <ButtonLink
            size="sm"
            variant="outline"
            to="/deals/new"
            search={newDealSearch}
          >
            <RiAddLine />
            New deal
          </ButtonLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {deals.length === 0 ? (
          <p className="text-sm text-muted-foreground">No deals yet.</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {deals.map((deal) => (
              <li
                key={deal.id}
                className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
              >
                <Link
                  to="/deals/$dealId"
                  params={{ dealId: deal.id }}
                  className="min-w-0 truncate text-sm font-medium hover:underline"
                >
                  {deal.name}
                </Link>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm text-muted-foreground">
                    {formatMoney(deal.amount, deal.currency)}
                  </span>
                  <DealStageBadge
                    stage={deal.stage as DealStage}
                    status={deal.status}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
