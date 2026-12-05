import { describe, expect, test } from "vitest"

import {
  createActivitySchema,
  createCompanySchema,
  createContactSchema,
  parseDateTime,
  updateContactSchema,
} from "@/lib/schemas"
import { safeRedirect } from "@/lib/safe-redirect"
import { countPages } from "@/server/crm.server"

describe("contact schemas", () => {
  test("create drops empty optional fields and trims", () => {
    expect(
      createContactSchema.parse({
        firstName: "  Ada ",
        lastName: "",
        email: "",
        companyId: "",
      })
    ).toEqual({ firstName: "Ada" })
  })

  test("create requires a name or an email", () => {
    expect(createContactSchema.safeParse({ phone: "123" }).success).toBe(false)
    expect(
      createContactSchema.safeParse({ email: "a@b.example" }).success
    ).toBe(true)
  })

  test("rejects invalid email and unknown stage", () => {
    expect(
      createContactSchema.safeParse({ firstName: "A", email: "nope" }).success
    ).toBe(false)
    expect(
      createContactSchema.safeParse({ firstName: "A", lifecycleStage: "vip" })
        .success
    ).toBe(false)
  })

  test("update turns cleared fields into null (clear) and keeps omitted ones undefined", () => {
    const parsed = updateContactSchema.parse({
      contactId: "c1",
      firstName: "Ada",
      email: "",
      companyId: "",
    })
    expect(parsed).toMatchObject({
      contactId: "c1",
      firstName: "Ada",
      email: null,
      companyId: null,
    })
    expect(parsed.phone).toBeUndefined()
  })
})

describe("company schema", () => {
  test("validates domain and website", () => {
    expect(
      createCompanySchema.safeParse({ name: "A", domain: "not a domain" })
        .success
    ).toBe(false)
    expect(
      createCompanySchema.safeParse({ name: "A", website: "ftp://x" }).success
    ).toBe(false)
    expect(
      createCompanySchema.parse({
        name: " Acme ",
        domain: "acme.example",
        website: "https://acme.example",
      })
    ).toEqual({
      name: "Acme",
      domain: "acme.example",
      website: "https://acme.example",
    })
    expect(createCompanySchema.safeParse({ name: "" }).success).toBe(false)
  })
})

describe("activity schema", () => {
  test("datetime-local values are read as UTC", () => {
    expect(parseDateTime("2030-05-01T09:30").toISOString()).toBe(
      "2030-05-01T09:30:00.000Z"
    )
    const parsed = createActivitySchema.parse({
      type: "task",
      title: "T",
      dueAt: "2030-05-01T09:30",
    })
    expect(parsed.dueAt?.toISOString()).toBe("2030-05-01T09:30:00.000Z")
  })

  test("rejects dates outside the CRM range", () => {
    expect(
      createActivitySchema.safeParse({
        type: "call",
        title: "T",
        occurredAt: "2099-01-01T00:00",
      }).success
    ).toBe(false)
    expect(
      createActivitySchema.safeParse({
        type: "call",
        title: "T",
        occurredAt: "garbage",
      }).success
    ).toBe(false)
  })

  test("requires a known type and a title", () => {
    expect(
      createActivitySchema.safeParse({ type: "fax", title: "T" }).success
    ).toBe(false)
    expect(
      createActivitySchema.safeParse({ type: "call", title: "  " }).success
    ).toBe(false)
  })
})

describe("safeRedirect", () => {
  test.each([
    ["/contacts?q=a", "/contacts?q=a"],
    ["https://evil.example", "/dashboard"],
    ["//evil.example", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["/sign-in", "/dashboard"],
    ["/sign-up?redirect=/x", "/dashboard"],
    [undefined, "/dashboard"],
    // F6: control characters, whitespace and backslashes (decoded `%09`,
    // `%0a`, `%5c`) are rejected, not passed on to a failing redirect.
    ["/\t/evil.example", "/dashboard"],
    ["/\n/evil.example", "/dashboard"],
    ["/\r\nSet-Cookie:x=y", "/dashboard"],
    ["/contacts\u0000", "/dashboard"],
    ["/ /evil.example", "/dashboard"],
    ["/contacts\\x", "/dashboard"],
    ["javascript:alert(1)", "/dashboard"],
    ["http:/evil.example", "/dashboard"],
    ["", "/dashboard"],
    ["/deals/abc#notes", "/deals/abc#notes"],
    ["/contacts?q=%25", "/contacts?q=%25"],
  ])("%j → %s", (input, expected) => {
    expect(safeRedirect(input)).toBe(expected)
  })
})

describe("countPages", () => {
  const pages = (sizes: number[]) => async (cursor: string | undefined) => {
    const i = cursor ? Number(cursor) : 0
    return {
      items: Array.from({ length: sizes[i] }, (_, k) => k),
      nextCursor: i + 1 < sizes.length ? String(i + 1) : null,
    }
  }

  test("counts every page", async () => {
    expect(await countPages(pages([100, 100, 7]))).toEqual({
      count: 207,
      capped: false,
    })
  })

  test("stops at the limit and reports capping", async () => {
    expect(await countPages(pages([100, 100, 100]), 200)).toEqual({
      count: 200,
      capped: true,
    })
  })
})
