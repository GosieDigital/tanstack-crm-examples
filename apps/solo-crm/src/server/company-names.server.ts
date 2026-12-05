import { auth } from "@/lib/auth.server"
import { crmCall } from "./crm.server"

/**
 * Names of the given companies, keyed by id (one lookup per distinct id).
 * Missing or inaccessible companies are left out.
 */
export async function companyNamesFor(
  companyIds: ReadonlyArray<string>,
  headers: Headers
): Promise<Record<string, string>> {
  const companies = await Promise.all(
    [...new Set(companyIds)].map((companyId) =>
      crmCall(() =>
        auth.api.crmGetCompany({ query: { companyId }, headers })
      ).catch(() => null)
    )
  )
  const names: Record<string, string> = {}
  for (const company of companies) if (company) names[company.id] = company.name
  return names
}
