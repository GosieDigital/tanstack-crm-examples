import { spawn } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { expect, test } from "@playwright/test"
import type {
  APIRequestContext,
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
} from "@playwright/test"

import { E2E_ENV } from "../playwright.config"

/**
 * End-to-end tests against the production build (see playwright.config.ts),
 * following PRÜFER's e2e plan (.coordination/reviews/00-architecture-review.md).
 * The tests run in order and share one fresh database: the first sign-up
 * creates the owner, everything after that runs as (or against) that owner.
 */
test.describe.configure({ mode: "serial" })

const owner = {
  name: "Grace Hopper",
  email: "grace@example.com",
  password: "correct-horse-battery",
}

/** Browser console errors (hydration mismatches, React errors…). */
function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = []
  page.on("console", (msg) => {
    // HTTP failures are checked by URL in `trackFailedResponses` instead.
    if (
      msg.type() === "error" &&
      !msg.text().startsWith("Failed to load resource")
    )
      errors.push(msg.text())
    if (msg.type() === "warning") errors.push(`warning: ${msg.text()}`)
  })
  page.on("pageerror", (err) => errors.push(err.message))
  return errors
}

/** Every 4xx/5xx response of the page as "STATUS path". */
function trackFailedResponses(page: Page): string[] {
  const failed: string[] = []
  page.on("response", (res) => {
    if (res.status() >= 400)
      failed.push(`${res.status()} ${new URL(res.url()).pathname}`)
  })
  return failed
}

/** Full page load, then wait until the app is hydrated (app-owned marker). */
async function open(page: Page, url: string) {
  await page.goto(url)
  await page.locator("html[data-app-ready]").waitFor({ state: "attached" })
}

/**
 * The owner's session, saved after the first-run sign-up. Tests reuse it
 * instead of signing in again: in production Better Auth allows only a few
 * sign-in attempts per 10 seconds, and without a proxy that forwards the
 * client IP all clients share that limit.
 */
let ownerState: BrowserContextOptions["storageState"]

async function ownerPage(
  browser: Browser,
  options: BrowserContextOptions = {}
) {
  if (!ownerState) throw new Error("the sign-up test must run first")
  const context = await browser.newContext({
    ...options,
    storageState: ownerState,
  })
  return context.newPage()
}

/** Picks an option of a labelled Base UI select. */
async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

/** Waits for an element's CSS animations (popup open/close) to finish. */
async function settled(locator: Locator) {
  await locator.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished))
  )
  return locator
}

/** Searches a labelled record picker (UI SDK combobox) and picks a result. */
async function pick(page: Page, label: string, search: string, option: string) {
  await page.getByRole("combobox", { name: label }).fill(search)
  await page.getByRole("option", { name: option }).click()
}

function postAuth(
  request: APIRequestContext,
  path: string,
  data: unknown,
  origin: string
) {
  return request.post(`${origin}/api/auth${path}`, {
    data,
    headers: { origin },
  })
}

test("signed-out visitors are sent to the first-run sign-up or to sign-in", async ({
  page,
  baseURL,
}) => {
  // No owner yet: `/` opens the first-run sign-up.
  await open(page, "/")
  await expect(page).toHaveURL(/\/sign-up$/)
  await expect(
    page.getByRole("heading", { name: "Create the owner account" })
  ).toBeVisible()
  // Protected pages redirect to sign-in, keeping the target.
  await open(page, "/contacts/some-id")
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fcontacts%2Fsome-id/)
  await open(page, "/deals")
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fdeals/)
  // The CRM API itself refuses anonymous calls.
  const res = await page.request.get(`${baseURL}/api/auth/crm/contact/list`)
  expect(res.status()).toBe(401)
})

test("first-run sign-up creates the owner; sign-up then closes", async ({
  page,
  browser,
  baseURL,
}) => {
  const errors = trackConsoleErrors(page)
  await open(page, "/sign-up")
  await page.getByLabel("Name").fill(owner.name)
  await page.getByLabel("Email").fill(owner.email)
  // A too-short password is stopped by the browser's form validation.
  await page.getByLabel("Password").fill("short")
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/sign-up$/)
  expect(
    await page
      .getByLabel("Password")
      .evaluate((el) => (el as HTMLInputElement).validity.tooShort)
  ).toBe(true)
  await page.getByLabel("Password").fill(owner.password)
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByText("Welcome back, Grace.")).toBeVisible()
  expect(errors).toEqual([])
  ownerState = await page.context().storageState()

  // A second visitor: the UI says sign-up is closed…
  const other = await browser.newContext()
  const visitor = await other.newPage()
  await open(visitor, "/sign-up")
  await expect(
    visitor.getByRole("heading", { name: "Sign-up is closed" })
  ).toBeVisible()
  await expect(visitor.getByLabel("Password")).toHaveCount(0)
  await open(visitor, "/")
  await expect(visitor).toHaveURL(/\/sign-in$/)
  await expect(
    visitor.getByRole("link", { name: "Create the owner account" })
  ).toHaveCount(0)
  // …and the server rejects a direct sign-up request.
  const res = await postAuth(
    other.request,
    "/sign-up/email",
    {
      name: "Intruder",
      email: "intruder@example.com",
      password: owner.password,
    },
    baseURL!
  )
  expect(res.status()).toBe(403)
  expect(((await res.json()) as { message: string }).message).toMatch(
    /Sign-up is closed/
  )
  await other.close()
})

test("server functions require a session and reject cross-site calls", async ({
  browser,
  baseURL,
}) => {
  const page = await ownerPage(browser)
  await open(page, "/dashboard")
  // Record a CRM server function request made by the app itself (one with input).
  const serverFnRequest = page.waitForRequest(
    (r) => r.url().includes("/_serverFn/") && r.url().includes("payload=")
  )
  await page.getByRole("link", { name: "Contacts" }).first().click()
  const recorded = await serverFnRequest
  const url = recorded.url()
  // Replay it as the app sends it (Start marks server-function calls with a header).
  const { cookie: _cookie, ...appHeaders } = await recorded.allHeaders()

  // Same-origin with the owner's cookie: allowed.
  const ok = await page.request.get(url, {
    headers: { ...appHeaders, "sec-fetch-site": "same-origin" },
  })
  expect(ok.status()).toBe(200)
  // Cross-site with the owner's cookie: rejected by the CSRF middleware.
  const crossSite = await page.request.get(url, {
    headers: { ...appHeaders, "sec-fetch-site": "cross-site" },
  })
  expect(crossSite.status()).toBe(403)
  // Same-origin without a session: 401.
  const anonymous = await browser.newContext()
  const signedOut = await anonymous.request.get(url, {
    headers: { ...appHeaders, "sec-fetch-site": "same-origin" },
  })
  expect(signedOut.status()).toBe(401)
  await anonymous.close()
  // A foreign Origin is rejected too.
  const foreign = await page.request.get(url, {
    headers: {
      ...appHeaders,
      "sec-fetch-site": "cross-site",
      origin: "https://evil.example",
    },
  })
  expect(foreign.status()).toBe(403)

  // A mutation (POST): record the app's own "create contact" call, then
  // replay it cross-site and from a foreign origin. Both are rejected and
  // nothing is written.
  await open(page, "/contacts/new")
  await page.getByLabel("First name").fill("Csrf")
  await page.getByLabel("Last name").fill("Probe")
  const createRequest = page.waitForRequest(
    (r) => r.url().includes("/_serverFn/") && r.method() === "POST"
  )
  await page.getByRole("button", { name: "Create contact" }).click()
  const create = await createRequest
  await expect(page.getByRole("heading", { name: "Csrf Probe" })).toBeVisible()
  const { cookie: _c, ...createHeaders } = await create.allHeaders()
  for (const extra of <Array<Record<string, string>>>[
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "cross-site", origin: "https://evil.example" },
  ]) {
    const replay = await page.request.post(create.url(), {
      headers: { ...createHeaders, ...extra },
      data: create.postData() ?? "",
    })
    expect(replay.status()).toBe(403)
  }
  const probes = async () => {
    const res = await page.request.get(
      `${baseURL}/api/auth/crm/contact/list?limit=100`
    )
    const body = (await res.json()) as {
      items: Array<{ id: string; firstName: string | null }>
    }
    return body.items.filter((c) => c.firstName === "Csrf")
  }
  const written = await probes()
  expect(written).toHaveLength(1)
  // Remove the probe so later tests see only their own records.
  const removed = await page.request.post(
    `${baseURL}/api/auth/crm/contact/delete`,
    { data: { contactId: written[0].id }, headers: { origin: baseURL! } }
  )
  expect(removed.ok()).toBe(true)
  expect(await probes()).toHaveLength(0)
  await page.context().close()
})

test("unknown records render not-found (404); unsafe redirects fall back", async ({
  browser,
}) => {
  const page = await ownerPage(browser)
  const errors = trackConsoleErrors(page)
  for (const [path, title] of [
    ["/contacts/does-not-exist", "Contact not found"],
    ["/companies/does-not-exist", "Company not found"],
    ["/deals/does-not-exist", "Deal not found"],
  ]) {
    const res = await page.goto(path)
    expect(res?.status(), path).toBe(404)
    await page.locator("html[data-app-ready]").waitFor({ state: "attached" })
    await expect(page.getByRole("heading", { name: title })).toBeVisible()
    await expect(page.getByText("Something went wrong")).toHaveCount(0)
  }
  // F6: control characters, backslashes and other origins in ?redirect=
  // fall back to the dashboard instead of failing or leaving the site.
  for (const redirect of [
    "/%09/evil.example",
    "/%0a/evil.example",
    "/%5Cevil.example",
    "//evil.example",
    "https://evil.example",
  ]) {
    const res = await page.goto(`/sign-in?redirect=${redirect}`)
    expect(res?.status(), redirect).toBeLessThan(400)
    await expect(page).toHaveURL(/\/dashboard$/)
  }
  expect(errors).toEqual([])
  await page.context().close()
})

test("built client assets contain no server code or secrets", () => {
  const dir = join(process.cwd(), "dist/client/assets")
  // The secret's VALUE is checked, not the name "BETTER_AUTH_SECRET": the
  // name appears in Better Auth's own client bundle (`better-auth/react` pulls
  // in @better-auth/core's env reader, a getter that reads `process.env` and
  // yields undefined in the browser). It carries no value.
  const forbidden = [
    "DatabaseSync",
    "node:sqlite",
    "better-auth-crm",
    "crmTrackActivity",
    E2E_ENV.BETTER_AUTH_SECRET,
  ]
  for (const file of readdirSync(dir)) {
    const text = readFileSync(join(dir, file), "utf8")
    for (const needle of forbidden)
      expect(text.includes(needle), `${needle} in ${file}`).toBe(false)
  }
})

test("the CRM workflow: contacts, companies, deals, notes, tasks, tags, timeline", async ({
  browser,
}) => {
  const page = await ownerPage(browser)
  const errors = trackConsoleErrors(page)
  const failedResponses = trackFailedResponses(page)
  await open(page, "/dashboard")

  // ── Company ────────────────────────────────────────────────────────────
  await page.getByRole("link", { name: "Companies" }).first().click()
  await page.getByRole("link", { name: "New company" }).first().click()
  await page.getByLabel("Name").fill("Analytical Engines Ltd")
  await page.getByLabel("Domain").fill("not a domain")
  await page.getByRole("button", { name: "Create company" }).click()
  await expect(
    page.getByText("Enter a domain such as example.com")
  ).toBeVisible()
  await expect(page.getByLabel("Domain")).toBeFocused()
  await page.getByLabel("Domain").fill("engines.example")
  await page.getByRole("button", { name: "Create company" }).click()
  await expect(
    page.getByRole("heading", { name: "Analytical Engines Ltd" })
  ).toBeVisible()
  const companyUrl = page.url()

  // ── Contacts (validation, company preselected, stage) ──────────────────
  await page.getByRole("link", { name: "Add" }).click()
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(
    page.getByText("Enter at least a first name, last name or email")
  ).toBeVisible()
  // Focus moves one frame after the error renders. Wait for it before
  // typing, or the move can land in the middle of the next fill.
  await expect(page.getByLabel("First name")).toBeFocused()
  await page.getByLabel("First name").fill("Ada")
  await page.getByLabel("Last name").fill("Lovelace")
  await page.getByLabel("Email").fill("not-an-email")
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(page.getByText("Enter a valid email address")).toBeVisible()
  // F10: focus moves to the first invalid field.
  await expect(page.getByLabel("Email")).toBeFocused()
  await page.getByLabel("Email").fill("ada@engines.example")
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(
    page.getByRole("heading", { name: "Ada Lovelace" })
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Analytical Engines Ltd" })
  ).toBeVisible()
  const contactUrl = page.url()

  await open(page, "/contacts/new")
  await page.getByLabel("First name").fill("Charles")
  await page.getByLabel("Last name").fill("Babbage")
  await page.getByLabel("Email").fill("first_last@engines.example")
  await choose(page, "Lifecycle stage", "Customer")
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(
    page.getByRole("heading", { name: "Charles Babbage" })
  ).toBeVisible()

  // ── Search and filter ──────────────────────────────────────────────────
  const searchFor = async (q: string) => {
    await open(page, `/contacts?q=${encodeURIComponent(q)}`)
  }
  await searchFor("ada")
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Charles Babbage" })).toHaveCount(
    0
  )
  await searchFor("ADA")
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()
  await searchFor("first_last")
  await expect(
    page.getByRole("link", { name: "Charles Babbage" })
  ).toBeVisible()
  await expect(page.getByRole("alert")).toHaveCount(0)
  await open(page, "/contacts")
  await page.getByRole("searchbox", { name: "Search contacts" }).fill("love")
  await page.getByRole("searchbox", { name: "Search contacts" }).press("Enter")
  await expect(page).toHaveURL(/q=love/)
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()
  await open(page, "/contacts?stage=customer")
  await expect(
    page.getByRole("link", { name: "Charles Babbage" })
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toHaveCount(0)

  // ── Notes, a task and tags on the contact ──────────────────────────────
  await open(page, contactUrl)
  await page
    .getByPlaceholder("Write a note…")
    .fill("Interested in the difference engine.")
  await page.getByRole("button", { name: "Add note" }).click()
  await expect(
    page.getByText("Interested in the difference engine.")
  ).toBeVisible()

  await page.getByRole("button", { name: "Log activity" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Type" }).click()
  await page.getByRole("option", { name: "Task" }).click()
  await dialog.getByLabel("Title").fill("Send the proposal")
  await dialog.getByLabel("Due (UTC)").fill("2099-01-15T09:30")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(
    dialog.getByText("Pick a date between 1970 and January 2038")
  ).toBeVisible()
  await expect(dialog.getByLabel("Due (UTC)")).toBeFocused()
  await dialog.getByLabel("Due (UTC)").fill("2037-06-15T09:30")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Send the proposal")).toBeVisible()
  await page.getByRole("button", { name: "Done" }).click()
  await expect(page.getByText("Completed", { exact: true })).toBeVisible()

  const tags = page.getByRole("list", { name: "Tags" })
  await page.getByLabel("Add a tag").fill("VIP")
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(tags.getByText("VIP")).toBeVisible()
  await page.getByLabel("Add a tag").fill("Investor")
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(tags.getByText("Investor")).toBeVisible()
  await page.getByRole("button", { name: "Remove tag Investor" }).click()
  await expect(tags.getByText("Investor")).toHaveCount(0)
  await expect(tags.getByText("VIP")).toBeVisible()

  // ── Edit the stage; the timeline records it (newest first) ─────────────
  await page.getByRole("link", { name: "Edit" }).click()
  await choose(page, "Lifecycle stage", "Prospect")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page).toHaveURL(contactUrl)
  const timeline = page.getByRole("list", { name: "Timeline" })
  await expect(timeline.getByRole("listitem").first()).toContainText(
    "Stage changed from Lead to Prospect"
  )
  await expect(timeline.getByRole("listitem").last()).toContainText(
    "Contact created"
  )

  // Direct load and refresh of a detail page (SSR + hydration).
  await page.reload()
  await page.locator("html[data-app-ready]").waitFor({ state: "attached" })
  await expect(
    page.getByRole("heading", { name: "Ada Lovelace" })
  ).toBeVisible()
  await expect(tags.getByText("VIP")).toBeVisible()

  // ── Deal from the contact page: linked to the contact and its company ──
  await page.getByRole("link", { name: "New deal" }).click()
  await expect(page.getByRole("heading", { name: "New deal" })).toBeVisible()
  await page.getByLabel("Name").fill("Difference engine")
  await page.getByLabel("Amount").fill("12,000")
  await page.getByRole("button", { name: "Create deal" }).click()
  await expect(
    page.getByText("Enter an amount such as 1200 or 1200.50")
  ).toBeVisible()
  await expect(page.getByLabel("Amount")).toBeFocused()
  await page.getByLabel("Amount").fill("12000.50")
  await choose(page, "Currency", "EUR")
  await page.getByRole("button", { name: "Create deal" }).click()
  await expect(
    page.getByRole("heading", { name: "Difference engine" })
  ).toBeVisible()
  const dealUrl = page.url()
  await expect(page.getByText("€12,000.50")).toBeVisible()
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Analytical Engines Ltd" }).first()
  ).toBeVisible()

  // Link a second contact, then unlink it.
  await pick(page, "Link a contact", "babb", "Charles Babbage")
  await page.getByRole("button", { name: "Link", exact: true }).click()
  await expect(
    page.getByRole("link", { name: "Charles Babbage" })
  ).toBeVisible()
  await page.getByRole("button", { name: "Unlink Charles Babbage" }).click()
  await expect(page.getByRole("link", { name: "Charles Babbage" })).toHaveCount(
    0
  )

  // Move through the pipeline to Won; a closed deal cannot move again.
  await choose(page, "Move to", "Proposal")
  await page.getByRole("button", { name: "Move deal" }).click()
  await expect(page.getByText("Moved to Proposal")).toBeVisible()
  await choose(page, "Move to", "Won")
  await page.getByRole("button", { name: "Move deal" }).click()
  await expect(page.getByText("This deal is closed.")).toBeVisible()
  await choose(page, "Move to", "Negotiation")
  await page.getByRole("button", { name: "Move deal" }).click()
  // The package's own message for a refused move is shown as is.
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "This lifecycle transition is not allowed" })
  ).toBeVisible()
  // F10: a server error that is not about a field focuses the alert.
  await expect(page.locator("[data-form-error]")).toBeFocused()
  // Moving to Won records two entries with the same timestamp ("Stage
  // changed…" and "Deal won"), so their relative order is not fixed.
  const dealTimeline = page.getByRole("list", { name: "Timeline" })
  await expect(dealTimeline).toContainText("Deal won")
  await expect(dealTimeline).toContainText("Stage changed from Proposal to Won")

  // The board shows the deal under Won; the contact page lists it.
  await open(page, "/deals")
  const won = page.getByRole("region", { name: "Won" })
  await expect(
    won.getByRole("link", { name: "Difference engine" })
  ).toBeVisible()
  await expect(won.getByText("€12,000.50").first()).toBeVisible()
  await open(page, contactUrl)
  await expect(
    page.getByRole("link", { name: "Difference engine" })
  ).toBeVisible()

  // An open deal for the dashboard value, created from the board.
  await open(page, "/deals/new")
  await page.getByLabel("Name").fill("Analytical engine")
  await page.getByLabel("Amount").fill("500")
  await page.getByRole("button", { name: "Create deal" }).click()
  await expect(
    page.getByRole("heading", { name: "Analytical engine" })
  ).toBeVisible()

  // ── Dashboard figures come from the real records ───────────────────────
  await open(page, "/dashboard")
  const figures = page.getByRole("region", { name: "Key figures" })
  await expect(
    figures.getByRole("link", { name: /Contacts\s*2/ })
  ).toBeVisible()
  await expect(
    figures.getByRole("link", { name: /Companies\s*1/ })
  ).toBeVisible()
  await expect(
    figures.getByRole("link", { name: /Open deals\s*1/ })
  ).toBeVisible()
  await expect(
    figures.getByRole("link", { name: /Open pipeline value\s*\$500\.00/ })
  ).toBeVisible()
  await expect(
    figures.getByRole("link", { name: /Open tasks\s*0/ })
  ).toBeVisible()

  // ── Delete a contact with the keyboard (Esc cancels, Enter confirms) ───
  await open(page, contactUrl)
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(confirm).toBeHidden()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Delete" }).focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/contacts$/)
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toHaveCount(0)
  await open(page, contactUrl)
  await expect(page.getByText("This contact does not exist")).toBeVisible()
  // Its deal is kept.
  await open(page, dealUrl)
  await expect(
    page.getByRole("heading", { name: "Difference engine" })
  ).toBeVisible()
  await open(page, companyUrl)
  await expect(
    page.getByRole("link", { name: "Difference engine" })
  ).toBeVisible()

  expect(errors).toEqual([])
  // F7: expected errors keep their status. The refused deal move is a 400
  // (shown in the alert above); the deleted contact's page is a 404.
  expect(failedResponses).toEqual([
    expect.stringMatching(/^400 \/_serverFn\//),
    `404 ${new URL(contactUrl).pathname}`,
  ])
})

test("record pickers search the server, by keyboard, with SSR labels", async ({
  browser,
}) => {
  const page = await ownerPage(browser)
  const errors = trackConsoleErrors(page)

  // ── Contact form: keyboard only (type, ArrowDown, Enter), then clear ───
  await open(page, "/contacts/new")
  await page.getByLabel("First name").fill("Mary")
  await page.getByLabel("Last name").fill("Somerville")
  const company = page.getByRole("combobox", { name: "Company" })
  await company.focus()
  await page.keyboard.type("analyt")
  const option = page.getByRole("option", { name: "Analytical Engines Ltd" })
  await expect(option).toBeVisible()
  // The label names both the input and the list.
  await expect(page.getByRole("listbox", { name: "Company" })).toBeVisible()
  // The list opens under the input, at its width.
  const inputBox = (await company.boundingBox())!
  const listBox = (await (
    await settled(page.locator("[data-slot=combobox-content]"))
  ).boundingBox())!
  expect(Math.abs(listBox.width - inputBox.width)).toBeLessThan(2)
  expect(Math.abs(listBox.x - inputBox.x)).toBeLessThan(2)
  expect(listBox.y).toBeGreaterThan(inputBox.y + inputBox.height - 1)
  await page.keyboard.press("ArrowDown")
  await expect(option).toHaveAttribute("data-highlighted", "")
  await page.keyboard.press("Enter")
  await expect(company).toHaveValue("Analytical Engines Ltd")
  await expect(page.getByRole("listbox")).toBeHidden()

  await page.getByRole("button", { name: "Clear company" }).click()
  await expect(company).toHaveValue("")
  await expect(company).toBeFocused()

  // A search without matches says so.
  await page.keyboard.type("zzz-nothing")
  await expect(
    page.getByText("No companies match “zzz-nothing”.")
  ).toBeVisible()
  await company.fill("")
  // A failed search shows only the error, not the previous results.
  await page.keyboard.type("analyt")
  await expect(option).toBeVisible()
  await page.route("**/_serverFn/**", (route) => route.abort())
  await page.keyboard.type("i")
  await expect(
    page.getByText("Couldn't load companies. Type to try again.")
  ).toBeVisible()
  await expect(page.getByRole("option")).toHaveCount(0)
  await page.unroute("**/_serverFn/**")
  await page.keyboard.press("Backspace")
  await expect(option).toBeVisible()
  await company.fill("")
  // Several words match the label, in any order and field.
  await page.keyboard.type("engines analytical")
  await expect(option).toBeVisible()
  await company.fill("")
  // The domain matches too.
  await page.keyboard.type("engines.example")
  await expect(option).toBeVisible()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(company).toHaveValue("Analytical Engines Ltd")
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(
    page.getByRole("heading", { name: "Mary Somerville" })
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Analytical Engines Ltd" })
  ).toBeVisible()

  // An unknown company id in a link is ignored, not a 404 (P3-L1).
  for (const path of [
    "/contacts/new?companyId=unknown",
    "/deals/new?companyId=unknown",
    "/contacts?companyId=unknown",
  ])
    expect((await page.request.get(path)).status(), path).toBe(200)

  // ── Edit page: the server HTML already shows the selected company ──────
  const editUrl = `${page.url()}/edit`
  const html = await (await page.request.get(editUrl)).text()
  expect(html).toMatch(/<input[^>]*value="Analytical Engines Ltd"/)
  // UI SDK submits the selected id through a hidden form control.
  expect(html).toMatch(/name="companyId"[^>]*>[A-Za-z0-9_-]+</)
  await open(page, editUrl)
  await expect(page.getByRole("combobox", { name: "Company" })).toHaveValue(
    "Analytical Engines Ltd"
  )
  // …and after client-side navigation to the edit page.
  await open(page, editUrl.replace(/\/edit$/, ""))
  await page.getByRole("link", { name: "Edit" }).click()
  await expect(page).toHaveURL(editUrl)
  await expect(page.getByRole("combobox", { name: "Company" })).toHaveValue(
    "Analytical Engines Ltd"
  )

  // ── Activity dialog: Escape and outside presses close the list first ──
  await open(page, "/activities")
  const logActivity = page.getByRole("button", { name: "Log activity" })
  const dialog = page.getByRole("dialog")
  const dialogCompany = dialog.getByRole("combobox", { name: "Company" })
  const title = dialog.getByLabel("Title")
  // Still open after its close animation would have finished (100ms).
  const dialogStaysOpen = async () => {
    await page.waitForTimeout(400)
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute("data-open", "")
  }
  const openDialogList = async () => {
    await dialogCompany.focus()
    await page.keyboard.type("analyt")
    await expect(option).toBeVisible()
  }

  await logActivity.click()
  await title.fill("Keep me")
  await openDialogList()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("listbox")).toBeHidden()
  await dialogStaysOpen()
  await expect(dialogCompany).toBeFocused()
  await expect(title).toHaveValue("Keep me")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(logActivity).toBeFocused()

  // Outside press: the first closes the list, the second the dialog.
  await logActivity.click()
  await title.fill("Keep me too")
  await openDialogList()
  await page.mouse.click(5, 5)
  await expect(page.getByRole("listbox")).toBeHidden()
  await dialogStaysOpen()
  await expect(title).toHaveValue("Keep me too")
  await page.mouse.click(5, 5)
  await expect(dialog).toBeHidden()

  // ── The modal dialog keeps Tab and Shift+Tab inside ────────────────────
  await logActivity.click()
  await expect(dialog).toBeVisible()
  const focusInDialog = () =>
    page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]')
      return d !== null && d.contains(document.activeElement)
    })
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press(key)
      expect(await focusInDialog(), `${key} #${i + 1}`).toBe(true)
    }
  }
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()

  // The picker inside the dialog saves with the activity.
  await logActivity.click()
  await title.fill("Picker call")
  await openDialogList()
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(dialogCompany).toHaveValue("Analytical Engines Ltd")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
  const entry = page.getByRole("listitem").filter({ hasText: "Picker call" })
  await expect(
    entry.getByRole("link", { name: "Analytical Engines Ltd" })
  ).toBeVisible()

  expect(errors).toEqual([])
})

test("Base UI popups keep their size next to UI SDK (CSS variables)", async ({
  browser,
}) => {
  // UI SDK registers --available-height/-width page-wide when a popup mounts;
  // the shadcn Select and DropdownMenu read them by inheritance.
  const page = await ownerPage(browser, {
    viewport: { width: 1280, height: 300 },
  })
  const errors = trackConsoleErrors(page)
  // In the viewport, and capped by the inherited --available-height (without
  // inheritance max-height is "none" and a long list grows off-screen).
  const inViewport = async (selector: string) => {
    const popup = await settled(page.locator(selector))
    const box = (await popup.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(300 + 1)
    const maxHeight = await popup.evaluate(
      (el) => getComputedStyle(el).maxHeight
    )
    expect(maxHeight).toMatch(/px$/)
    expect(parseFloat(maxHeight)).toBeLessThanOrEqual(300)
  }

  await open(page, "/contacts/new")
  const company = page.getByRole("combobox", { name: "Company" })
  await company.focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.locator("[data-slot=combobox-content]")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-slot=combobox-content]")).toBeHidden()

  await choose(page, "Lifecycle stage", "Lead")
  await page.getByRole("combobox", { name: "Lifecycle stage" }).click()
  await expect(page.locator("[data-slot=select-content]")).toBeVisible()
  await inViewport("[data-slot=select-content]")
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Account menu" }).click()
  await expect(page.locator("[data-slot=dropdown-menu-content]")).toBeVisible()
  await inViewport("[data-slot=dropdown-menu-content]")
  await page.keyboard.press("Escape")

  expect(errors).toEqual([])
})

test("pagination walks the contact list page by page", async ({
  browser,
  baseURL,
}) => {
  const page = await ownerPage(browser)
  // 25 contacts per page: create enough for a second page through the API.
  for (let i = 1; i <= 26; i++) {
    const res = await page.request.post(
      `${baseURL}/api/auth/crm/contact/create`,
      {
        data: {
          firstName: "Bulk",
          lastName: `Contact ${String(i).padStart(2, "0")}`,
        },
        headers: { origin: baseURL! },
      }
    )
    expect(res.ok()).toBe(true)
  }
  await open(page, "/contacts")
  await expect(
    page.getByRole("link", { name: "Bulk Contact 26" })
  ).toBeVisible()
  await page.getByRole("link", { name: "Next" }).click()
  await expect(page).toHaveURL(/cursor=/)
  await expect(
    page.getByRole("link", { name: "Charles Babbage" })
  ).toBeVisible()
  await page.getByRole("link", { name: "First page" }).click()
  await expect(
    page.getByRole("link", { name: "Bulk Contact 26" })
  ).toBeVisible()
})

test("mobile (375px): the navigation sheet opens, navigates and closes", async ({
  browser,
}) => {
  const page = await ownerPage(browser, {
    viewport: { width: 375, height: 812 },
  })
  await open(page, "/dashboard")
  const noHorizontalScroll = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  expect(await noHorizontalScroll()).toBe(true)

  await page.getByRole("button", { name: "Toggle Sidebar" }).click()
  const sheet = page.getByRole("dialog")
  await expect(sheet).toBeVisible()
  await sheet.getByRole("link", { name: "Deals" }).click()
  await expect(page).toHaveURL(/\/deals$/)
  await expect(sheet).toBeHidden()
  await expect(page.getByRole("heading", { name: "Deals" })).toBeVisible()
  expect(await noHorizontalScroll()).toBe(true)
  await open(page, "/contacts")
  expect(await noHorizontalScroll()).toBe(true)
  await page.context().close()
})

test("sign out and in; the session survives reloads and new tabs", async ({
  browser,
}) => {
  const page = await ownerPage(browser)
  const context = page.context()
  const errors = trackConsoleErrors(page)
  await open(page, "/dashboard")
  await page.reload()
  await page.locator("html[data-app-ready]").waitFor({ state: "attached" })
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  const second = await context.newPage()
  await open(second, "/companies")
  await expect(
    second.getByRole("link", { name: "Analytical Engines Ltd" })
  ).toBeVisible()
  await second.close()

  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("menuitem", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/sign-in/)
  await open(page, "/companies")
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fcompanies/)
  await page.getByLabel("Email").fill(owner.email)
  await page.getByLabel("Password").fill("wrong-password")
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByLabel("Password").fill(owner.password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/companies$/)
  expect(errors).toEqual([])
})

test("data persists across a server restart", async ({ request }) => {
  // A second production server process on the same database file.
  const port = 3101
  const origin = `http://localhost:${port}`
  const server = spawn("npm", ["start"], {
    env: {
      ...process.env,
      ...E2E_ENV,
      PORT: String(port),
      BETTER_AUTH_URL: origin,
    },
    stdio: "ignore",
    detached: true,
  })
  try {
    await expect
      .poll(
        async () =>
          (
            await request.get(`${origin}/sign-in`).catch(() => null)
          )?.status() ?? 0,
        {
          timeout: 30_000,
        }
      )
      .toBe(200)
    const signedIn = await postAuth(
      request,
      "/sign-in/email",
      { email: owner.email, password: owner.password },
      origin
    )
    expect(signedIn.status()).toBe(200)
    const contacts = await request.post(
      `${origin}/api/auth/crm/contact/query`,
      {
        data: { filter: { field: "lastName", op: "eq", value: "Babbage" } },
        headers: { origin },
      }
    )
    expect(contacts.status()).toBe(200)
    const body = (await contacts.json()) as {
      items: Array<{ firstName: string }>
    }
    expect(body.items.map((c) => c.firstName)).toEqual(["Charles"])
  } finally {
    if (server.pid) process.kill(-server.pid)
  }
})
