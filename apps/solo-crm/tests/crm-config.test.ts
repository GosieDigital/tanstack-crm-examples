import { describe, expect, test } from "vitest"
import { isAPIError } from "better-auth/api"

import { createTestAuth, signUp } from "./helpers"

/**
 * Integration tests of the production Better Auth + CRM configuration
 * (`createAuth`) on a migrated in-memory SQLite database.
 */

async function expectApiError(promise: Promise<unknown>, status: number) {
  try {
    await promise
  } catch (error) {
    expect(isAPIError(error)).toBe(true)
    if (isAPIError(error)) expect(error.statusCode).toBe(status)
    return
  }
  throw new Error(`expected an APIError with status ${status}`)
}

describe("solo CRM configuration", () => {
  test("migrations create the CRM tables of the enabled modules only", async () => {
    const { database } = await createTestAuth()
    const tables = database
      .prepare("select name from sqlite_master where type = 'table' order by name")
      .all()
      .map((r) => (r as { name: string }).name)
    expect(tables).toEqual(
      expect.arrayContaining([
        "user",
        "session",
        "account",
        "verification",
        "crmContact",
        "crmCompany",
        "crmActivity",
        "crmActivityRecord",
        "crmNote",
      ]),
    )
    // Disabled modules add no tables.
    expect(tables).not.toContain("crmDeal")
    expect(tables).not.toContain("crmWebhook")
  })

  test("contacts get the configured default lifecycle stage", async () => {
    const { auth } = await createTestAuth()
    const { headers, user } = await signUp(auth)
    const contact = await auth.api.crmCreateContact({ body: { firstName: "Ada" }, headers })
    expect(contact.lifecycleStage).toBe("lead")
    expect(contact.scopeId).toBe(user.id)
  })

  test("anonymous requests are rejected", async () => {
    const { auth } = await createTestAuth()
    await expectApiError(
      auth.api.crmListContacts({ query: {}, headers: new Headers() }),
      401,
    )
  })

  test("each user has a private CRM scope", async () => {
    const { auth } = await createTestAuth()
    const alice = await signUp(auth)
    const bob = await signUp(auth)

    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Secret", email: "secret@example.com" },
      headers: alice.headers,
    })
    const company = await auth.api.crmCreateCompany({ body: { name: "Hidden Inc" }, headers: alice.headers })

    // Bob sees nothing of Alice's CRM…
    const bobContacts = await auth.api.crmListContacts({ query: {}, headers: bob.headers })
    expect(bobContacts.items).toEqual([])
    const bobSearch = await auth.api.crmQueryContacts({
      body: { filter: { field: "email", op: "contains", value: "secret" } },
      headers: bob.headers,
    })
    expect(bobSearch.items).toEqual([])
    // …cannot read, change or delete her records by id…
    await expectApiError(auth.api.crmGetContact({ query: { contactId: contact.id }, headers: bob.headers }), 404)
    await expectApiError(
      auth.api.crmUpdateContact({ body: { contactId: contact.id, firstName: "Pwned" }, headers: bob.headers }),
      404,
    )
    await expectApiError(auth.api.crmDeleteCompany({ body: { companyId: company.id }, headers: bob.headers }), 404)
    // …and cannot attach his records to her company.
    await expect(
      auth.api.crmCreateContact({ body: { firstName: "Bob's", companyId: company.id }, headers: bob.headers }),
    ).rejects.toSatisfy(isAPIError)

    // Alice's data is untouched.
    const still = await auth.api.crmGetContact({ query: { contactId: contact.id }, headers: alice.headers })
    expect(still.firstName).toBe("Secret")
  })

  test("only the CRM owner can be assigned as an owner", async () => {
    const { auth } = await createTestAuth()
    const alice = await signUp(auth)
    const bob = await signUp(auth)
    await expect(
      auth.api.crmCreateContact({
        body: { firstName: "X", ownerUserId: bob.user.id },
        headers: alice.headers,
      }),
    ).rejects.toSatisfy(isAPIError)
    const own = await auth.api.crmCreateContact({
      body: { firstName: "Y", ownerUserId: alice.user.id },
      headers: alice.headers,
    })
    expect(own.ownerUserId).toBe(alice.user.id)
  })

  test("search (query model) is case-insensitive across text fields", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUp(auth)
    await auth.api.crmCreateContact({ body: { firstName: "Ada", lastName: "Lovelace" }, headers })
    await auth.api.crmCreateContact({ body: { firstName: "Alan", email: "alan@turing.example" }, headers })
    const fields = ["firstName", "lastName", "email", "jobTitle", "phone"] as const
    const search = (q: string) =>
      auth.api.crmQueryContacts({
        body: {
          filter: { or: fields.map((field) => ({ field, op: "contains" as const, value: q })) },
          sortBy: { field: "createdAt", direction: "desc" },
        },
        headers,
      })
    expect((await search("LOVE")).items.map((c) => c.firstName)).toEqual(["Ada"])
    expect((await search("turing")).items.map((c) => c.firstName)).toEqual(["Alan"])
    expect((await search("a")).items).toHaveLength(2)
  })

  test("companies, notes and activities work together", async () => {
    const { auth } = await createTestAuth()
    const { headers, user } = await signUp(auth)
    const company = await auth.api.crmCreateCompany({ body: { name: "Acme", domain: "acme.example" }, headers })
    const contact = await auth.api.crmCreateContact({
      body: { firstName: "Wile", companyId: company.id },
      headers,
    })

    const note = await auth.api.crmCreateNote({ body: { contactId: contact.id, content: "Likes rockets" }, headers })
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
    expect(task.status).toBe("open")
    const done = await auth.api.crmUpdateActivity({ body: { activityId: task.id, status: "completed" }, headers })
    expect(done.status).toBe("completed")
    expect(done.completedAt).toBeInstanceOf(Date)

    const openTasks = await auth.api.crmListActivities({ query: { type: "task", status: "open" }, headers })
    expect(openTasks.items).toEqual([])

    // Deleting the company detaches its contacts; deleting a contact removes
    // its notes but keeps its activities (unlinked).
    await auth.api.crmDeleteCompany({ body: { companyId: company.id }, headers })
    const detached = await auth.api.crmGetContact({ query: { contactId: contact.id }, headers })
    expect(detached.companyId).toBeNull()
    await auth.api.crmDeleteContact({ body: { contactId: contact.id }, headers })
    await expectApiError(auth.api.crmGetNote({ query: { noteId: note.id }, headers }), 404)
    const kept = await auth.api.crmGetActivity({ query: { activityId: task.id }, headers })
    expect(kept.contactId).toBeNull()
  })

  test("dates outside the CRM's portable range are rejected", async () => {
    const { auth } = await createTestAuth()
    const { headers } = await signUp(auth)
    await expectApiError(
      auth.api.crmCreateActivity({
        body: { type: "task", title: "Far future", dueAt: new Date("2099-01-01T00:00:00Z") },
        headers,
      }),
      400,
    )
  })
})
