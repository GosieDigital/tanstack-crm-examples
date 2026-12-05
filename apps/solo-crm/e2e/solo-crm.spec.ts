import { expect, test } from "@playwright/test"
import type { Page } from "@playwright/test"

/**
 * One user journey through the whole app. Fails on any browser console
 * error (hydration mismatches, React errors, failed requests).
 */

function trackConsoleErrors(page: Page): string[] {
  const errors: string[] = []
  page.on("console", (msg) => {
    // HTTP failures are checked by URL in `trackFailedResponses` instead.
    if (msg.type() === "error" && !msg.text().startsWith("Failed to load resource")) {
      errors.push(msg.text())
    }
  })
  page.on("pageerror", (err) => errors.push(err.message))
  return errors
}

/** Every 4xx/5xx response as "STATUS path". */
function trackFailedResponses(page: Page): string[] {
  const failed: string[] = []
  page.on("response", (res) => {
    if (res.status() >= 400) failed.push(`${res.status()} ${new URL(res.url()).pathname}`)
  })
  return failed
}

/** Full page load, then wait until the app is hydrated (interactive). */
async function open(page: Page, url: string) {
  await page.goto(url)
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
}

const unique = Date.now().toString(36)
const user = {
  name: "Grace Hopper",
  email: `grace-${unique}@example.com`,
  password: "correct-horse-battery",
}

test("protected pages redirect to sign-in", async ({ page }) => {
  await open(page, "/contacts")
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fcontacts/)
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
})

test("full CRM workflow", async ({ page }) => {
  const errors = trackConsoleErrors(page)
  const failedResponses = trackFailedResponses(page)

  // Sign up → dashboard
  await open(page, "/sign-up")
  await page.getByLabel("Name").fill(user.name)
  await page.getByLabel("Email").fill(user.email)
  await page.getByLabel("Password").fill(user.password)
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  await expect(page.getByText("Welcome back, Grace.")).toBeVisible()

  // Create a company
  await page.getByRole("link", { name: "Companies" }).first().click()
  await page.getByRole("link", { name: "New company" }).first().click()
  await page.getByLabel("Name").fill("Analytical Engines Ltd")
  await page.getByLabel("Domain").fill("not a domain")
  await page.getByRole("button", { name: "Create company" }).click()
  await expect(page.getByText("Enter a domain such as example.com")).toBeVisible()
  await page.getByLabel("Domain").fill("engines.example")
  await page.getByLabel("Industry").fill("Computing")
  await page.getByRole("button", { name: "Create company" }).click()
  await expect(page.getByRole("heading", { name: "Analytical Engines Ltd" })).toBeVisible()
  const companyUrl = page.url()

  // Add a contact from the company page (company preselected)
  await page.getByRole("link", { name: "Add" }).click()
  await expect(page.getByRole("heading", { name: "New contact" })).toBeVisible()
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(page.getByText("Enter at least a first name, last name or email")).toBeVisible()
  await page.getByLabel("First name").fill("Ada")
  await page.getByLabel("Last name").fill("Lovelace")
  await page.getByLabel("Email").fill("ada@engines.example")
  await page.getByLabel("Job title").fill("Mathematician")
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Analytical Engines Ltd" })).toBeVisible()
  const contactUrl = page.url()

  // A second contact, as a customer
  await open(page, "/contacts/new")
  await page.getByLabel("First name").fill("Charles")
  await page.getByLabel("Last name").fill("Babbage")
  await page.getByRole("combobox", { name: "Lifecycle stage" }).click()
  await page.getByRole("option", { name: "Customer" }).click()
  await page.getByRole("button", { name: "Create contact" }).click()
  await expect(page.getByRole("heading", { name: "Charles Babbage" })).toBeVisible()

  // List, search and filter
  await page.getByRole("link", { name: "Contacts" }).first().click()
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Charles Babbage" })).toBeVisible()
  await page.getByRole("searchbox", { name: "Search contacts" }).fill("LOVE")
  await page.getByRole("searchbox", { name: "Search contacts" }).press("Enter")
  await expect(page).toHaveURL(/q=LOVE/)
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Charles Babbage" })).toHaveCount(0)
  await open(page, "/contacts?stage=customer")
  await expect(page.getByRole("link", { name: "Charles Babbage" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toHaveCount(0)

  // Notes and a task on the contact
  await open(page, contactUrl)
  await page.getByPlaceholder("Write a note…").fill("Interested in the difference engine.")
  await page.getByRole("button", { name: "Add note" }).click()
  await expect(page.getByText("Interested in the difference engine.")).toBeVisible()

  await page.getByRole("button", { name: "Log activity" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Type" }).click()
  await page.getByRole("option", { name: "Task" }).click()
  await dialog.getByLabel("Title").fill("Send the proposal")
  await dialog.getByLabel("Due (UTC)").fill("2099-01-15T09:30")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog.getByText("Pick a date between 1970 and January 2038")).toBeVisible()
  await dialog.getByLabel("Due (UTC)").fill("2037-06-15T09:30")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Send the proposal")).toBeVisible()
  await expect(page.getByText("Open", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Done" }).click()
  await expect(page.getByText("Completed", { exact: true })).toBeVisible()

  // Edit the contact
  await page.getByRole("link", { name: "Edit" }).click()
  await page.getByLabel("Job title").fill("Analyst")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page).toHaveURL(contactUrl)
  await expect(page.getByText("Analyst at Analytical Engines Ltd")).toBeVisible()

  // Direct navigation (full server render + hydration) of a detail page
  await page.reload()
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible()
  await open(page, companyUrl)
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible()

  // Dashboard figures come from the real records
  await open(page, "/dashboard")
  const figures = page.getByRole("region", { name: "Key figures" })
  await expect(figures.getByRole("link", { name: /Contacts\s*2/ })).toBeVisible()
  await expect(figures.getByRole("link", { name: /Companies\s*1/ })).toBeVisible()
  await expect(figures.getByRole("link", { name: /Open tasks\s*0/ })).toBeVisible()

  // Delete a contact
  await open(page, contactUrl)
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click()
  await expect(page).toHaveURL(/\/contacts$/)
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toHaveCount(0)
  await open(page, contactUrl)
  await expect(page.getByText("This contact does not exist")).toBeVisible()

  // Sign out, then protected pages redirect; sign back in
  await open(page, "/dashboard")
  await page.getByRole("button", { name: "Account menu" }).click()
  await page.getByRole("menuitem", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/sign-in/)
  await open(page, "/companies")
  await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fcompanies/)
  await page.getByLabel("Email").fill(user.email)
  await page.getByLabel("Password").fill("wrong-password")
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByLabel("Password").fill(user.password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/companies$/)
  await expect(page.getByRole("link", { name: "Analytical Engines Ltd" })).toBeVisible()

  expect(errors).toEqual([])
  // Expected: the deleted contact's page (404) and the wrong password (401).
  expect(failedResponses).toEqual([
    `404 ${new URL(contactUrl).pathname}`,
    "401 /api/auth/sign-in/email",
  ])
})

test("users cannot see each other's records", async ({ browser }) => {
  const a = await browser.newPage()
  const b = await browser.newPage({ storageState: { cookies: [], origins: [] } })
  for (const [page, name] of [
    [a, "Owner"],
    [b, "Intruder"],
  ] as const) {
    await open(page, "/sign-up")
    await page.getByLabel("Name").fill(name)
    await page.getByLabel("Email").fill(`${name.toLowerCase()}-${unique}@example.com`)
    await page.getByLabel("Password").fill(user.password)
    await page.getByRole("button", { name: "Create account" }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
  }
  await open(a, "/contacts/new")
  await a.getByLabel("First name").fill("Secret")
  await a.getByRole("button", { name: "Create contact" }).click()
  await expect(a.getByRole("heading", { name: "Secret" })).toBeVisible()
  const secretUrl = a.url()

  await open(b, secretUrl)
  await expect(b.getByText("This contact does not exist")).toBeVisible()
  await open(b, "/contacts")
  await expect(b.getByText("No contacts yet")).toBeVisible()
})
