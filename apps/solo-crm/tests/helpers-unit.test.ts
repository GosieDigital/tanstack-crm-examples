import { describe, expect, test } from "vitest"

import { parseServerEnv } from "@/lib/env-schema.server"
import {
  assignTagSchema,
  companyNamesSchema,
  createDealSchema,
  fromMinorUnits,
  noInputSchema,
  recordSearchSchema,
  toMinorUnits,
  updateDealSchema,
} from "@/lib/schemas"
import { toSearchTerm } from "@/lib/search"
import { describeTimelineEntry } from "@/lib/timeline"

describe("toSearchTerm", () => {
  test("keeps ordinary terms", () => {
    expect(toSearchTerm("Ada")).toBe("Ada")
    expect(toSearchTerm("  ada@example.com ")).toBe("ada@example.com")
  })
  test("drops the characters the CRM rejects and keeps the longest part", () => {
    expect(toSearchTerm("first_last")).toBe("first")
    expect(toSearchTerm("a_lovelace")).toBe("lovelace")
    expect(toSearchTerm("100%")).toBe("100")
    expect(toSearchTerm("back\\slash")).toBe("slash")
  })
  test("returns undefined when nothing searchable is left", () => {
    expect(toSearchTerm(undefined)).toBeUndefined()
    expect(toSearchTerm("")).toBeUndefined()
    expect(toSearchTerm("%_\\")).toBeUndefined()
  })
})

describe("deal amounts", () => {
  test("convert exactly between form values and minor units", () => {
    expect(toMinorUnits("1200")).toBe(120000)
    expect(toMinorUnits("1200.5")).toBe(120050)
    expect(toMinorUnits("0.07")).toBe(7)
    expect(fromMinorUnits(120050)).toBe("1200.50")
    expect(fromMinorUnits(120000)).toBe("1200")
    expect(fromMinorUnits(null)).toBe("")
  })
  test("create validates and converts; update clears with null", () => {
    const created = createDealSchema.parse({
      name: " Licence ",
      amount: "99.90",
      currency: "EUR",
      expectedCloseDate: "2027-03-31",
      companyId: "",
    })
    expect(created).toMatchObject({
      name: "Licence",
      amount: 9990,
      currency: "EUR",
    })
    expect(created.expectedCloseDate?.toISOString()).toBe(
      "2027-03-31T00:00:00.000Z"
    )
    expect(created.companyId).toBeUndefined()

    expect(
      createDealSchema.safeParse({
        name: "X",
        amount: "1,200",
        currency: "USD",
      }).success
    ).toBe(false)
    expect(
      createDealSchema.safeParse({
        name: "X",
        amount: "99999999",
        currency: "USD",
      }).success
    ).toBe(false)
    expect(
      createDealSchema.safeParse({
        name: "X",
        currency: "USD",
        expectedCloseDate: "2099-01-01",
      }).success
    ).toBe(false)
    expect(
      createDealSchema.safeParse({ name: "", currency: "USD" }).success
    ).toBe(false)

    const updated = updateDealSchema.parse({
      dealId: "d1",
      amount: "",
      expectedCloseDate: "",
      companyId: "",
    })
    expect(updated).toMatchObject({
      amount: null,
      expectedCloseDate: null,
      companyId: null,
    })
  })
})

describe("tag assignment", () => {
  test("needs exactly one of tagId or name", () => {
    const ref = { entityType: "contact", entityId: "c1" }
    expect(assignTagSchema.safeParse({ ...ref, tagId: "t1" }).success).toBe(
      true
    )
    expect(assignTagSchema.safeParse({ ...ref, name: "VIP" }).success).toBe(
      true
    )
    expect(assignTagSchema.safeParse(ref).success).toBe(false)
    expect(
      assignTagSchema.safeParse({ ...ref, tagId: "t1", name: "VIP" }).success
    ).toBe(false)
    expect(
      assignTagSchema.safeParse({
        entityType: "user",
        entityId: "u1",
        tagId: "t1",
      }).success
    ).toBe(false)
  })
  test("record picker search: optional text, trimmed, at most 100 characters", () => {
    expect(recordSearchSchema.parse({})).toEqual({})
    expect(recordSearchSchema.parse({ q: "  ada  " })).toEqual({ q: "ada" })
    expect(recordSearchSchema.safeParse({ q: "x".repeat(100) }).success).toBe(
      true
    )
    expect(recordSearchSchema.safeParse({ q: "x".repeat(101) }).success).toBe(
      false
    )
    expect(recordSearchSchema.safeParse({ q: 42 }).success).toBe(false)
    expect(recordSearchSchema.safeParse(undefined).success).toBe(false)
  })
  test("company names: up to 100 non-empty ids", () => {
    expect(companyNamesSchema.safeParse({ companyIds: [] }).success).toBe(true)
    expect(
      companyNamesSchema.safeParse({ companyIds: ["c1", "c2"] }).success
    ).toBe(true)
    expect(
      companyNamesSchema.safeParse({
        companyIds: Array.from({ length: 101 }, (_, i) => `c${i}`),
      }).success
    ).toBe(false)
    expect(companyNamesSchema.safeParse({ companyIds: [""] }).success).toBe(
      false
    )
    expect(
      companyNamesSchema.safeParse({ companyIds: ["x".repeat(201)] }).success
    ).toBe(false)
    expect(companyNamesSchema.safeParse({}).success).toBe(false)
  })
  test("functions without input reject any payload", () => {
    expect(noInputSchema.safeParse(undefined).success).toBe(true)
    expect(noInputSchema.safeParse({ anything: true }).success).toBe(false)
  })
})

describe("server environment", () => {
  const valid = {
    BETTER_AUTH_SECRET: "x".repeat(32),
    BETTER_AUTH_URL: "http://localhost:3000",
  }
  test("accepts a valid environment and defaults the database path", () => {
    expect(parseServerEnv(valid)).toEqual({
      ...valid,
      DATABASE_PATH: "./data/solo-crm.db",
    })
    expect(
      parseServerEnv({ ...valid, BETTER_AUTH_URL: "https://crm.example.com/" })
        .BETTER_AUTH_URL
    ).toBe("https://crm.example.com")
  })
  test("fails fast on a missing or short secret", () => {
    expect(() =>
      parseServerEnv({ BETTER_AUTH_URL: valid.BETTER_AUTH_URL })
    ).toThrow(/BETTER_AUTH_SECRET is not set/)
    expect(() =>
      parseServerEnv({ ...valid, BETTER_AUTH_SECRET: "short" })
    ).toThrow(/at least 32 characters/)
  })
  test("fails fast on a malformed BETTER_AUTH_URL", () => {
    expect(() =>
      parseServerEnv({ ...valid, BETTER_AUTH_URL: undefined })
    ).toThrow(/BETTER_AUTH_URL/)
    expect(() =>
      parseServerEnv({ ...valid, BETTER_AUTH_URL: "localhost:3000" })
    ).toThrow(/BETTER_AUTH_URL/)
    expect(() =>
      parseServerEnv({ ...valid, BETTER_AUTH_URL: "http://localhost:3000/app" })
    ).toThrow(/origin only/)
  })
})

describe("timeline text", () => {
  test("describes the CRM's built-in entries", () => {
    expect(
      describeTimelineEntry("crm.contact.created", { stage: "lead" })
    ).toBe("Contact created")
    expect(
      describeTimelineEntry("crm.contact.updated", {
        fields: ["firstName", "email"],
      })
    ).toBe("Updated first name, email")
    expect(
      describeTimelineEntry("crm.lifecycle.stage_changed", {
        model: "contact",
        from: "lead",
        to: "customer",
      })
    ).toBe("Stage changed from Lead to Customer")
    expect(
      describeTimelineEntry("crm.lifecycle.stage_changed", {
        model: "sales",
        from: "proposal",
        to: "won",
      })
    ).toBe("Stage changed from Proposal to Won")
    expect(
      describeTimelineEntry("crm.deal.lost", {
        pipeline: "sales",
        stage: "lost",
      })
    ).toBe("Deal lost")
    expect(describeTimelineEntry("crm.something_new", null)).toBe(
      "something new"
    )
  })
})
