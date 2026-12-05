import { describe, expect, test } from "vitest"
import { isNotFound } from "@tanstack/react-router"

import { CLIENT_IP_HEADER, withClientIp } from "@/lib/client-ip.server"
import { parseServerEnv } from "@/lib/env-schema.server"
import { toSearchTerm } from "@/lib/search"
import {
  CrmActionError,
  INVALID_SEARCH_MESSAGE,
  mapCrmError,
} from "@/server/crm-errors"
import { createAuth } from "@/lib/create-auth"
import { TEST_ORIGIN, createTestAuth, signUpOwner } from "./helpers"

/**
 * Tests of the app's own layer (review finding F12): the error mapping the
 * server functions use (`crmCall` → `mapCrmError`), fed with REAL errors from
 * the CRM package, and the client-IP handling of the server entry (F8).
 */

async function crmError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error("expected the CRM call to fail")
}

describe("CRM error mapping used by every server function (F7)", () => {
  test("a missing record becomes notFound() with status 404", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    // Thunks: each call starts only when it is awaited, so no rejected
    // promise is left unhandled while an earlier one is being checked.
    for (const call of [
      () =>
        auth.api.crmGetContact({ query: { contactId: "missing" }, headers }),
      () =>
        auth.api.crmGetCompany({ query: { companyId: "missing" }, headers }),
      () => auth.api.crmGetDeal({ query: { dealId: "missing" }, headers }),
    ]) {
      const mapped = mapCrmError(await crmError(call()))
      expect(mapped.status).toBe(404)
      expect(isNotFound(mapped.error)).toBe(true)
    }
  })

  test("an invalid deal transition becomes a readable 400 error", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    const deal = await auth.api.crmCreateDeal({
      body: { name: "Closed deal" },
      headers,
    })
    await auth.api.crmMoveDealStage({
      body: { dealId: deal.id, stage: "lost" },
      headers,
    })
    const mapped = mapCrmError(
      await crmError(
        auth.api.crmMoveDealStage({
          body: { dealId: deal.id, stage: "proposal" },
          headers,
        })
      )
    )
    expect(mapped.status).toBe(400)
    expect(mapped.error).toBeInstanceOf(CrmActionError)
    expect((mapped.error as CrmActionError).code).toBe("INVALID_TRANSITION")
    expect((mapped.error as Error).message).toBe(
      "This lifecycle transition is not allowed"
    )
  })

  test("a rejected search term gets a readable message, never the raw one", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    const search = (value: string) =>
      auth.api.crmQueryContacts({
        body: { filter: { field: "email", op: "contains", value } },
        headers,
      })
    const mapped = mapCrmError(await crmError(search("first_last")))
    expect(mapped.status).toBe(400)
    expect((mapped.error as Error).message).toBe(INVALID_SEARCH_MESSAGE)
    // The app never sends such a term: the sanitizer makes it valid.
    await expect(search(toSearchTerm("first_last")!)).resolves.toBeDefined()
    await expect(search(toSearchTerm("100%")!)).resolves.toBeDefined()
    await expect(search(toSearchTerm("back\\slash")!)).resolves.toBeDefined()
  })

  test("a duplicate tag maps to 409; unknown errors stay unexpected (500)", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    await auth.api.crmCreateTag({ body: { name: "VIP" }, headers })
    const mapped = mapCrmError(
      await crmError(auth.api.crmCreateTag({ body: { name: "vip" }, headers }))
    )
    expect(mapped.status).toBe(409)
    expect(mapped.error).toBeInstanceOf(CrmActionError)

    const bug = new TypeError("boom")
    expect(mapCrmError(bug)).toEqual({ status: undefined, error: bug })
  })
})

describe("client IP for rate limiting (F8)", () => {
  const request = (headers: Record<string, string> = {}) =>
    new Request(`${TEST_ORIGIN}/api/auth/sign-in/email`, {
      method: "POST",
      headers,
      body: "{}",
    })

  test("without a proxy, the peer address replaces any client-sent value", async () => {
    const forged = request({ [CLIENT_IP_HEADER]: "1.2.3.4" })
    const out = withClientIp(forged, "203.0.113.7", undefined)
    expect(out.headers.get(CLIENT_IP_HEADER)).toBe("203.0.113.7")
    expect(await out.text()).toBe("{}")

    const unknownPeer = withClientIp(
      request({ [CLIENT_IP_HEADER]: "1.2.3.4" }),
      undefined,
      undefined
    )
    expect(unknownPeer.headers.has(CLIENT_IP_HEADER)).toBe(false)
  })

  test("behind a trusted proxy, the request is passed on unchanged", () => {
    const proxied = request({ "x-real-ip": "198.51.100.9" })
    expect(withClientIp(proxied, "10.0.0.1", "x-real-ip")).toBe(proxied)
  })

  test("Better Auth reads only the configured header", async () => {
    const { auth } = await createTestAuth({ migrate: false })
    expect(auth.options.advanced.ipAddress.ipAddressHeaders).toEqual([
      CLIENT_IP_HEADER,
    ])
    const proxied = createAuth({
      database: (await createTestAuth({ migrate: false })).database,
      baseURL: TEST_ORIGIN,
      secret: "test-secret-test-secret-test-secret-123",
      trustedIpHeader: "x-real-ip",
    })
    expect(proxied.options.advanced.ipAddress.ipAddressHeaders).toEqual([
      "x-real-ip",
    ])
  })

  test("TRUSTED_IP_HEADER is optional and must be a header name", () => {
    const base = {
      BETTER_AUTH_URL: "http://localhost:3000",
      BETTER_AUTH_SECRET: "x".repeat(32),
    }
    expect(parseServerEnv(base).TRUSTED_IP_HEADER).toBeUndefined()
    expect(
      parseServerEnv({ ...base, TRUSTED_IP_HEADER: "" }).TRUSTED_IP_HEADER
    ).toBeUndefined()
    expect(
      parseServerEnv({ ...base, TRUSTED_IP_HEADER: " X-Real-IP " })
        .TRUSTED_IP_HEADER
    ).toBe("x-real-ip")
    expect(() =>
      parseServerEnv({ ...base, TRUSTED_IP_HEADER: "x-real-ip: 1.2.3.4" })
    ).toThrow(/TRUSTED_IP_HEADER/)
  })
})
