import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The headline of the printed answer. */
const answer = (page: Page) => page.locator(".paper[data-phase='answered'] .meaning, .paper[data-phase='failed'] .meaning");

test("the first call connects by itself, and an own call with a body lands in the history without its token", async ({ page }) => {
  await page.goto("/");
  await expect(answer(page)).toHaveText(/It worked/);
  await expect(page.getByRole("region", { name: "Body of the answer" })).toContainText('"genre": "mystery"');

  await page.locator(".key", { hasText: "POST" }).click();
  await page.getByRole("textbox", { name: "Address" }).fill("/api/practice/echo?a=1");
  await page.getByRole("tab", { name: "Auth" }).click();
  await page.locator(".choice-item", { hasText: "Bearer token" }).click();
  await page.getByLabel("Token", { exact: true }).fill("practice-secret-token");
  await page.getByRole("tab", { name: /^Body/ }).first().click();
  await page.locator(".choice-item", { hasText: "JSON" }).click();
  await page.getByRole("textbox", { name: "JSON body" }).fill('{"tea": "masala"');
  await expect(page.locator("#json-says")).toContainText("Line 1");
  await page.getByRole("textbox", { name: "JSON body" }).fill('{"tea": "masala"}');
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("region", { name: "Body of the answer" })).toContainText('"tea": "masala"');
  await expect(page.getByRole("region", { name: "Body of the answer" })).toContainText("Bearer practice-secret-token");

  // The code asks for the token instead of showing it.
  await page.getByRole("tab", { name: "Code" }).click();
  await expect(page.getByRole("region", { name: "The request as cURL" })).toContainText("API_TOKEN");
  await expect(page.getByRole("region", { name: "The request as cURL" })).not.toContainText("practice-secret-token");

  // It survives a new visit, without the secret.
  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  expect(saved).toContain("masala");
  expect(saved).not.toContain("practice-secret-token");
  await page.reload();
  await page.getByRole("button", { name: "History" }).click();
  await page.locator(".history .drawer-item").first().click();
  await expect(page.getByRole("textbox", { name: "Address" })).toHaveValue("/api/practice/echo?a=1");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("One thing is missing")).toBeVisible();
});

test("an API that blocks web pages is explained, and the relay gets through", async ({ page }) => {
  await page.route("https://closed.example/**", (route) => (route.request().method() === "HEAD" ? route.fulfill({ status: 200 }) : route.abort("failed")));
  await page.route("**/api/relay", async (route) => {
    const [head] = route.request().postDataBuffer()!.toString().split("\n");
    expect(JSON.parse(head)).toMatchObject({ method: "GET", url: "https://closed.example/v1/tea" });
    const lines = [
      { type: "stage", stage: "find", ms: 4 },
      { type: "answer", status: 200, url: "https://closed.example/v1/tea", redirected: false, headers: [["content-type", "application/json"]], truncated: false, timing: { find: 4, connect: 9, secure: 12, wait: 40, receive: 1, total: 66 } },
    ];
    await route.fulfill({ contentType: "application/x-ndjson", body: `${lines.map((line) => JSON.stringify(line)).join("\n")}\n{"tea":true}` });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Address" }).fill("closed.example/v1/tea");
  await page.keyboard.press("Enter");
  await expect(answer(page)).toHaveText("This API does not take calls from web pages");
  await page.getByRole("button", { name: "Send it through our relay" }).click();
  await expect(answer(page)).toHaveText(/It worked/);
  await expect(page.getByText("Measured by our relay.")).toBeVisible();
});

test("the lights change and stay changed", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark colours" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("everyone can use it, in light and in dark", async ({ page }) => {
  test.slow();
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    for (const path of ["/", "/privacy"]) {
      await page.goto(path);
      if (path === "/") {
        await expect(answer(page)).toHaveText(/It worked/);
        for (const tab of ["Auth", "Code"]) {
          await page.getByRole("tab", { name: tab }).click();
          await audit(page, `${theme} ${tab}`);
        }
        await page.getByRole("button", { name: "Lessons" }).click();
      }
      await audit(page, `${theme} ${path}`);
    }
  }
});

async function audit(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((item) => `${name} ${item.id}: ${item.nodes[0].target}`)).toEqual([]);
}
