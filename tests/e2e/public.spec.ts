import { expect, test } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`public pages fit ${width}px and expose operator login only`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ["/", "/login"]) {
      await page.goto(path)
      await expect(page.locator("h1")).toBeVisible()
      await expect(page.getByText("demo@example.com")).toHaveCount(0)
      await expect(page.getByText("Fill in the demo login")).toHaveCount(0)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      expect(overflow, `${path} must not overflow at ${width}px`).toBe(false)
    }
  })
}

test("all operator pages require a session", async ({ page }) => {
  for (const route of ["/overview", "/requests", "/pools", "/prices", "/map", "/analytics", "/loans"]) {
    await page.goto(route)
    await expect(page).toHaveURL(/\/login$/)
  }
})

test("public content stays visible with JavaScript disabled", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto("/")
  await expect(page.locator("h1")).toBeVisible()
  await expect(page.locator("#call-title")).toBeVisible()
  await page.goto("/login")
  await expect(page.getByLabel("Email address")).toBeVisible()
  await context.close()
})

test("reduced motion leaves headings readable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")
  await expect(page.locator("h1")).toBeVisible()
  expect(await page.locator("h1").evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1)
})

test("Kannada login remains available without demo access", async ({ page }) => {
  await page.goto("/login")
  await page.getByRole("button", { name: "ಕನ್ನಡ", exact: true }).click()
  await expect(page.locator("html")).toHaveAttribute("lang", "kn")
  await expect(page.locator('input[type="email"]')).toBeVisible()
  await expect(page.getByText("demo@example.com")).toHaveCount(0)
})

test("failed login recovers rather than leaving the submit button disabled", async ({ page }) => {
  await page.route("**/auth/v1/otp**", (route) => route.abort())
  await page.goto("/login")
  await page.getByLabel("Email address").fill("operator@example.test")
  await page.getByRole("button", { name: "Send login link", exact: true }).click()
  await expect(page.getByRole("button", { name: "Send login link", exact: true })).toBeEnabled()
})

for (const path of ["/", "/login"]) {
  test(`@a11y ${path} has no serious or critical automated violations`, async ({ page }) => {
    await page.goto(path)
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([])
  })
}
