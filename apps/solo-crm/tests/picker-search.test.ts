import { describe, expect, test } from "vitest"

import {
  MAX_SEARCH_TOKENS,
  everyTokenInSomeField,
  toSearchTokens,
} from "@/lib/search"
import { createTestAuth, signUpOwner } from "./helpers"

// The record pickers search word by word (P3-M1): typing the label a picker
// shows, such as "Ada Lovelace", must find that record.

describe("toSearchTokens", () => {
  test("splits on whitespace, sanitizes each word, drops duplicates", () => {
    expect(toSearchTokens("  Ada   Lovelace ")).toEqual(["Ada", "Lovelace"])
    expect(toSearchTokens("first_last  ada")).toEqual(["first", "ada"])
    expect(toSearchTokens("ada ada")).toEqual(["ada"])
    expect(toSearchTokens("% _ \\")).toEqual([])
    expect(toSearchTokens(undefined)).toEqual([])
  })
  test(`keeps at most ${MAX_SEARCH_TOKENS} words`, () => {
    expect(toSearchTokens("a b c d e f")).toEqual(["a", "b", "c", "d"])
  })
})

describe("everyTokenInSomeField", () => {
  test("AND over words of OR over fields", () => {
    expect(everyTokenInSomeField([], ["name"])).toBeNull()
    expect(everyTokenInSomeField(["ada"], ["firstName", "lastName"])).toEqual({
      or: [
        { field: "firstName", op: "contains", value: "ada" },
        { field: "lastName", op: "contains", value: "ada" },
      ],
    })
    const filter = everyTokenInSomeField(["a", "b"], ["firstName"])
    expect(filter).toEqual({
      and: [
        { or: [{ field: "firstName", op: "contains", value: "a" }] },
        { or: [{ field: "firstName", op: "contains", value: "b" }] },
      ],
    })
  })
})

describe("picker search against the CRM query model", () => {
  test("the full name finds the contact; 4 words stay within the limits", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    for (const [firstName, lastName] of [
      ["Ada", "Lovelace"],
      ["Ada", "Byron"],
      ["Charles", "Babbage"],
    ])
      await auth.api.crmCreateContact({
        body: { firstName, lastName },
        headers,
      })
    const search = (q: string, fields: ReadonlyArray<string>) =>
      auth.api.crmQueryContacts({
        body: {
          // The same filter shapes as searchContactOptions.
          filter: everyTokenInSomeField(
            toSearchTokens(q),
            fields as ReadonlyArray<"firstName" | "lastName" | "email">
          )!,
          limit: 20,
        },
        headers,
      })
    const names = (page: Awaited<ReturnType<typeof search>>) =>
      page.items.map((c) => `${c.firstName} ${c.lastName}`).sort()

    const nameFields = ["firstName", "lastName", "email"]
    expect(names(await search("Ada Lovelace", nameFields))).toEqual([
      "Ada Lovelace",
    ])
    expect(names(await search("lovelace ADA", nameFields))).toEqual([
      "Ada Lovelace",
    ])
    expect(names(await search("Ada", nameFields))).toEqual([
      "Ada Byron",
      "Ada Lovelace",
    ])
    // 4 words × 3 fields = 12 conditions, depth 3: accepted by the CRM.
    expect(names(await search("a b c d", nameFields))).toEqual([])
  })

  test("a multi-word company name finds the company in any word order", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    await auth.api.crmCreateCompany({
      body: { name: "Analytical Engines Ltd" },
      headers,
    })
    await auth.api.crmCreateCompany({ body: { name: "Engines Inc" }, headers })
    const page = await auth.api.crmQueryCompanies({
      body: {
        filter: everyTokenInSomeField(toSearchTokens("engines analytical"), [
          "name",
          "domain",
          "industry",
        ] as const)!,
        limit: 20,
      },
      headers,
    })
    expect(page.items.map((c) => c.name)).toEqual(["Analytical Engines Ltd"])
  })
})
