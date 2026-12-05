import { readFileSync } from "node:fs"
import { describe, expect, test } from "vitest"
import { isAPIError } from "better-auth/api"
import { getMigrations } from "better-auth/db/migration"

import { SIGN_UP_CLOSED_MESSAGE } from "@/lib/create-auth"
import { toSearchTerm } from "@/lib/search"
import { describeTimelineEntry } from "@/lib/timeline"
import {
  TEST_ORIGIN,
  createTestAuth,
  signUpOwner,
  signUpRequest,
  withTimeout,
} from "./helpers"

/**
 * Integration tests of the production Better Auth + CRM configuration
 * (`createAuth`) on a migrated SQLite file (node:sqlite).
 */

async function expectApiError(
  promise: Promise<unknown>,
  status: number,
  code?: string
) {
  try {
    await promise
  } catch (error) {
    expect(isAPIError(error)).toBe(true)
    if (isAPIError(error)) {
      expect(error.statusCode).toBe(status)
      if (code)
        expect((error.body as { code?: string } | undefined)?.code).toBe(code)
    }
    return
  }
  throw new Error(`expected an APIError with status ${status}`)
}

const EXPECTED_TABLES = [
  "account",
  "crmActivity",
  "crmActivityRecord",
  "crmActivityRecordTag",
  "crmCompany",
  "crmCompanyTag",
  "crmContact",
  "crmContactTag",
  "crmDeal",
  "crmDealContact",
  "crmDealTag",
  "crmNote",
  "crmTag",
  "session",
  "user",
  "verification",
]

describe("database migrations", () => {
  test("create the 4 Better Auth and 12 CRM tables, and re-run as a no-op", async () => {
    const { auth, database } = await createTestAuth()
    const tables = database
      .prepare(
        "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name"
      )
      .all()
      .map((r) => (r as { name: string }).name)
    expect(tables).toEqual(EXPECTED_TABLES)

    const again = await getMigrations(auth.options)
    expect(again.toBeCreated).toEqual([])
    expect(again.toBeAdded).toEqual([])
  })

  test("the committed schema matches what the migrations create", async () => {
    const { auth } = await createTestAuth({ migrate: false })
    const sql = await (await getMigrations(auth.options)).compileMigrations()
    const normalize = (text: string) => text.replace(/\s+/g, " ").trim()
    const committed = readFileSync(
      new URL("../migrations/schema.sql", import.meta.url),
      "utf8"
    )
    expect(normalize(committed)).toBe(normalize(sql))
  })
})

describe("first-run owner sign-up (ADR-0003)", () => {
  test("the first sign-up succeeds; any later one is rejected with 403", async () => {
    const { auth, database } = await createTestAuth()
    const first = await withTimeout(signUpRequest(auth, "owner@example.com"))
    expect(first.status).toBe(200)

    const second = await withTimeout(
      signUpRequest(auth, "intruder@example.com")
    )
    expect(second.status).toBe(403)
    expect(((await second.json()) as { message?: string }).message).toBe(
      SIGN_UP_CLOSED_MESSAGE
    )

    // Also through the server API, not only over HTTP.
    await expectApiError(
      withTimeout(
        auth.api.signUpEmail({
          body: {
            name: "Other",
            email: "other@example.com",
            password: "correct-horse-battery",
          },
        })
      ),
      403
    )
    const users = database.prepare("select count(*) as n from user").get() as {
      n: number
    }
    expect(users.n).toBe(1)
  })

  test("concurrent first sign-ups create exactly one owner", async () => {
    const { auth, database } = await createTestAuth()
    const responses = await withTimeout(
      Promise.all(
        ["a@example.com", "b@example.com", "c@example.com"].map((email) =>
          signUpRequest(auth, email)
        )
      )
    )
    expect(responses.map((r) => r.status).sort()).toEqual([200, 403, 403])
    const users = database.prepare("select count(*) as n from user").get() as {
      n: number
    }
    expect(users.n).toBe(1)
  })
})

describe("CRM authorization", () => {
  test("anonymous requests are rejected over HTTP and through the server API", async () => {
    const { auth } = await createTestAuth()
    await signUpOwner(auth)
    const res = await auth.handler(
      new Request(`${TEST_ORIGIN}/api/auth/crm/contact/list`)
    )
    expect(res.status).toBe(401)
    await expectApiError(
      auth.api.crmListContacts({ query: {}, headers: new Headers() }),
      401
    )
  })

  test("the owner can use the CRM; contacts get the default stage", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Ada" },
      headers,
    })
    expect(contact.lifecycleStage).toBe("lead")
  })
})

describe("search", () => {
  test("is case-insensitive and survives %, _ and \\ after sanitizing", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    await auth.api.crmCreateContact({
      body: { firstName: "Ada", lastName: "Lovelace" },
      headers,
    })
    await auth.api.crmCreateContact({
      body: { firstName: "Alan", email: "first_last@turing.example" },
      headers,
    })
    const fields = ["firstName", "lastName", "email"] as const
    const search = (q: string) =>
      auth.api.crmQueryContacts({
        body: {
          filter: {
            or: fields.map((field) => ({
              field,
              op: "contains" as const,
              value: q,
            })),
          },
          sortBy: { field: "createdAt", direction: "desc" },
        },
        headers,
      })
    expect((await search("ada")).items.map((c) => c.firstName)).toEqual(["Ada"])
    expect((await search("ADA")).items.map((c) => c.firstName)).toEqual(["Ada"])
    // The raw term is rejected by the CRM, which is why the app sanitizes it.
    await expectApiError(search("first_last"), 400, "INVALID_QUERY")
    expect(
      (await search(toSearchTerm("first_last")!)).items.map((c) => c.firstName)
    ).toEqual(["Alan"])
  })
})

describe("deals", () => {
  test("move through the pipeline; won is final and sets status and closedAt", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Grace" },
      headers,
    })
    const deal = await auth.api.crmCreateDeal({
      body: { name: "Compiler licence", amount: 120050, currency: "USD" },
      headers,
    })
    expect(deal.stage).toBe("qualification")
    expect(deal.status).toBe("open")

    await auth.api.crmLinkDealContact({
      body: { dealId: deal.id, contactId: contact.id },
      headers,
    })
    const contactDeals = await auth.api.crmListContactDeals({
      query: { contactId: contact.id },
      headers,
    })
    expect(contactDeals.items.map((l) => l.dealId)).toEqual([deal.id])

    const won = await auth.api.crmMoveDealStage({
      body: { dealId: deal.id, stage: "won" },
      headers,
    })
    expect(won.status).toBe("won")
    expect(won.closedAt).toBeInstanceOf(Date)
    // A closed deal cannot move: the CRM rejects it and the UI shows the error.
    await expectApiError(
      auth.api.crmMoveDealStage({
        body: { dealId: deal.id, stage: "proposal" },
        headers,
      }),
      400,
      "INVALID_TRANSITION"
    )

    const timeline = await auth.api.crmListTimeline({
      query: { dealId: deal.id },
      headers,
    })
    const texts = timeline.items.map((e) =>
      describeTimelineEntry(e.type, e.properties)
    )
    expect(texts).toContain("Deal won")
    expect(texts).toContain("Deal created in Qualification")
  })

  test("deleting a company keeps its contacts and deals, without the company", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    const company = await auth.api.crmCreateCompany({
      body: { name: "Acme" },
      headers,
    })
    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Wile", companyId: company.id },
      headers,
    })
    const deal = await auth.api.crmCreateDeal({
      body: { name: "Rockets", companyId: company.id },
      headers,
    })
    await auth.api.crmDeleteCompany({
      body: { companyId: company.id },
      headers,
    })
    expect(
      (
        await auth.api.crmGetContact({
          query: { contactId: contact.id },
          headers,
        })
      ).companyId
    ).toBeNull()
    expect(
      (await auth.api.crmGetDeal({ query: { dealId: deal.id }, headers }))
        .companyId
    ).toBeNull()
  })
})

describe("tags, notes and activities", () => {
  test("tags are assigned, listed and removed; duplicate names conflict", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Ada" },
      headers,
    })
    const tag = await auth.api.crmCreateTag({ body: { name: "VIP" }, headers })
    // The app reuses the existing tag when the CRM reports this conflict.
    await expectApiError(
      auth.api.crmCreateTag({ body: { name: " vip " }, headers }),
      409
    )
    const found = await auth.api.crmListTags({
      query: { name: "vip" },
      headers,
    })
    expect(found.items.map((t) => t.id)).toEqual([tag.id])

    const ref = { entityType: "contact" as const, entityId: contact.id }
    await auth.api.crmAssignTag({ body: { tagId: tag.id, ...ref }, headers })
    expect(
      (await auth.api.crmListRecordTags({ query: ref, headers })).items.map(
        (t) => t.name
      )
    ).toEqual(["VIP"])
    await auth.api.crmUnassignTag({ body: { tagId: tag.id, ...ref }, headers })
    expect(
      (await auth.api.crmListRecordTags({ query: ref, headers })).items
    ).toEqual([])
  })

  test("notes and tasks; deleting a contact removes its notes and keeps activities", async () => {
    const { auth } = await createTestAuth()
    const { headers, user } = await signUpOwner(auth)
    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Wile" },
      headers,
    })
    const note = await auth.api.crmCreateNote({
      body: { contactId: contact.id, content: "Likes rockets" },
      headers,
    })
    expect(note.authorUserId).toBe(user.id)

    const task = await auth.api.crmCreateActivity({
      body: {
        type: "task",
        title: "Call back",
        status: "open",
        dueAt: new Date("2030-01-01T10:00:00Z"),
        contactId: contact.id,
      },
      headers,
    })
    const done = await auth.api.crmUpdateActivity({
      body: { activityId: task.id, status: "completed" },
      headers,
    })
    expect(done.status).toBe("completed")
    expect(done.completedAt).toBeInstanceOf(Date)

    await auth.api.crmDeleteContact({
      body: { contactId: contact.id },
      headers,
    })
    await expectApiError(
      auth.api.crmGetNote({ query: { noteId: note.id }, headers }),
      404
    )
    expect(
      (
        await auth.api.crmGetActivity({
          query: { activityId: task.id },
          headers,
        })
      ).contactId
    ).toBeNull()
  })

  test("dates outside the CRM's portable range are rejected", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUpOwner(auth)
    await expectApiError(
      auth.api.crmCreateActivity({
        body: {
          type: "task",
          title: "Far future",
          dueAt: new Date("2099-01-01T00:00:00Z"),
        },
        headers,
      }),
      400
    )
  })
})
