import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Collect anything the browser complains about: script errors, blocked
// resources (CSP), failed requests, and requests to other sites.
function watch(page) {
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error" || /Content Security Policy|Permissions-Policy/i.test(m.text())) problems.push(`console: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`failed request: ${r.url()} (${r.failure()?.errorText})`));
  page.on("request", (r) => { if (!r.url().startsWith("http://127.0.0.1:4173/") && !r.url().startsWith("data:")) problems.push(`request to another site: ${r.url()}`); });
  return problems;
}

// Every published page except 404.html, which has its own test below.
const pages = ["/", "/privacy", "/what-happens-next"];

for (const path of pages) {
  test(`${path} loads cleanly with no errors or outside requests`, async ({ page }) => {
    const problems = watch(page);
    const res = await page.goto(path);
    expect(res.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    expect(problems).toEqual([]);
  });

  test(`${path} has exactly one main heading, and the decorative star isn't read aloud`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    for (const h of await page.getByRole("heading").all()) {
      const name = await h.evaluate((el) => el.textContent);
      expect(await h.getAttribute("aria-label")).toBeNull();
      await expect(h).toHaveAccessibleName(name.trim().replace(/\s+/g, " "));
    }
  });

  test(`${path} accessibility: no WCAG 2.2 AA problems (axe)`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test("security headers are applied", async ({ page }) => {
  const res = await page.goto("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("default-src 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
});

test("all images load", async ({ page }) => {
  await page.goto("/");
  const images = page.locator("img");
  for (const img of await images.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
});

test("main content is visible and readable", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/A Little Insight\s+by Bec/);
  for (const name of ["A little about Bec", "Mini readings", "Phone readings", "Questions", "Book a reading"]) await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
  // Heading must not be hidden behind the hero photo.
  const h1 = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(h1.width).toBeGreaterThan(50);
});

for (const width of [320, 375, 768, 1024, 1440, 1920]) {
  test(`no sideways scrolling at ${width}px wide`, async ({ page, isMobile }) => {
    test.skip(isMobile, "phone and tablet projects use their own screen size");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("no sideways scrolling on this device", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("menu links reach their sections", async ({ page }) => {
  await page.goto("/");
  // Every menu link must exist (a renamed section fails here rather than being skipped).
  const nav = page.locator(".site-header nav a");
  const targets = await nav.evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute("href")]));
  expect(targets.map(([name]) => name)).toEqual(["About", "Mini", "Phone", "Questions", "Book"]);
  for (const [name, href] of targets) {
    const a = page.locator(".site-header nav").getByRole("link", { name, exact: true });
    if (!(await a.isVisible())) continue; // very small phones show only Book
    await a.click();
    await expect(page.locator(href)).toBeInViewport();
  }
});

test("questions open and close without any scripts", async ({ page }) => {
  await page.goto("/");
  const first = page.locator("#questions details").first();
  await first.locator("summary").click();
  await expect(first).toHaveAttribute("open", "");
  await expect(first.locator("p").first()).toBeVisible();
  await first.locator("summary").click();
  await expect(first).not.toHaveAttribute("open", "");
});

test("email and social links are correct and safe", async ({ page }) => {
  await page.goto("/");
  for (const a of await page.locator('a[href^="mailto:"]').all()) expect(await a.getAttribute("href")).toMatch(/^mailto:[^@]+@alittleinsight\.com\.au/);
  for (const a of await page.locator('a[target="_blank"]').all()) expect(await a.getAttribute("rel")).toContain("noopener");
});

test("keyboard users can skip to content", async ({ page, browserName, isMobile }) => {
  test.skip(isMobile || browserName === "webkit", "Safari only tabs to links when the user turns that on");
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});

test("missing pages show the 404 page", async ({ page }) => {
  const problems = watch(page);
  const res = await page.goto("/no-such-page");
  expect(res.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // The page's own 404 status is expected; anything else is a problem.
  expect(problems.filter((p) => !/status of 404/.test(p))).toEqual([]);
});
