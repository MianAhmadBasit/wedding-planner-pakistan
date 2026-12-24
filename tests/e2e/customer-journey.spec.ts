import { expect, test } from "@playwright/test"

/**
 * Journey A: sign up → onboarding → budget estimate → expense → partial and
 * full payment → dashboard figures. Each run uses a fresh account.
 */
test("customer plans a wedding and tracks payments", async ({ page }) => {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`

  // Sign up
  await page.goto("/signup")
  await page.getByLabel("Your name").fill("Ayesha Khan")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill("correct-horse-42")
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/onboarding/)

  // Onboarding creates the wedding
  await page.getByLabel("Wedding name").fill("Ayesha & Bilal")
  await page.getByLabel("City", { exact: true }).selectOption({ label: "Lahore" })
  await page.getByLabel("Total budget").fill("30 lakh")
  await page.getByLabel("Expected guests").fill("300")
  await page.getByRole("button", { name: "Create my wedding plan" }).click()
  await expect(page).toHaveURL(/\/w\/[0-9a-f-]{36}$/)
  await expect(page.getByRole("heading", { name: "Ayesha & Bilal" })).toBeVisible()
  const weddingUrl = page.url()

  // Calculator: save and apply the estimate
  await page.goto(`${weddingUrl}/budget/calculator`)
  await expect(page.getByText("Indicative estimate only.").first()).toBeVisible()
  await page.getByRole("button", { name: /Save estimate/ }).click()
  await expect(page.getByText(/Estimate v1 saved/)).toBeVisible()

  // Expense of PKR 50,000
  await page.goto(`${weddingUrl}/expenses`)
  await page.getByLabel("What was it for?").fill("Mehndi dholak")
  await page.getByLabel("Amount").fill("50000")
  await page.getByLabel("Budget category").selectOption({ label: "Music, sound, and lighting" })
  await page.getByRole("button", { name: "Add expense" }).click()
  await expect(page.getByRole("cell", { name: "Mehndi dholak" })).toBeVisible()

  // Partial payment, then the rest
  await page.goto(`${weddingUrl}/payments`)
  await page.getByLabel("Paying for").selectOption({ index: 1 })
  await page.getByLabel("Amount").first().fill("20000")
  await page.getByRole("button", { name: "Record payment" }).click()
  await expect(page.getByText("Payment recorded.")).toBeVisible()

  // Overpayment is refused by the database
  await page.getByLabel("Paying for").selectOption({ index: 1 })
  await page.getByLabel("Amount").first().fill("40000")
  await page.getByRole("button", { name: "Record payment" }).click()
  await expect(page.getByText(/exceeds the remaining balance/)).toBeVisible()

  await page.getByLabel("Amount").first().fill("30000")
  await page.getByRole("button", { name: "Record payment" }).click()
  // Fully paid: nothing is left to pay, so the payment form is replaced.
  await expect(page.getByText("Nothing is waiting for payment.")).toBeVisible()

  // Dashboard figures
  await page.goto(weddingUrl)
  const card = (label: string) => page.locator("div.rounded-xl", { has: page.getByText(label, { exact: true }) }).first()
  await expect(card("Total budget")).toContainText("PKR 3,000,000")
  await expect(card("Actual expenses")).toContainText("PKR 50,000")
  await expect(card("Paid")).toContainText("PKR 50,000")
  await expect(card("Outstanding")).toContainText("PKR 0")
})

test("signed-out visitors are sent to login and private pages are hidden", async ({ page }) => {
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/)
  const res = await page.request.get("/w/00000000-0000-0000-0000-000000000000/reports/csv", { maxRedirects: 0 })
  expect([307, 404]).toContain(res.status())
})

test("public calculator works without an account", async ({ page }) => {
  await page.goto("/wedding-budget-calculator")
  await page.getByLabel("Guests").fill("200")
  await page.getByRole("button", { name: "Calculate" }).click()
  await expect(page.getByText("Indicative total (typical)")).toBeVisible()
  await expect(page.getByText(/Indicative estimate only/).first()).toBeVisible()
})
