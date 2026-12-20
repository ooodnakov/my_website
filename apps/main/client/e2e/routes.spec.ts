import { expect, test } from "@playwright/test";

const APP_ROUTES = [
  "/",
  "/en",
  "/ru",
  "/cv/",
  "/cv/en",
  "/cv/ru",
  "/legacy/",
  "/legacy/archive/projects/",
  "/legacy/archive/events/",
  "/legacy/archive/gallery/",
  "/legacy/archive/counter/",
  "/legacy/archive/video/",
  "/legacy/archive/link/",
  "/legacy/archive/files/",
];

for (const route of APP_ROUTES) {
  test(`production route renders cleanly: ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      const origin = new URL(page.url() || "http://127.0.0.1:5000/").origin;
      if (response.url().startsWith(origin) && response.status() >= 400) {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    if (route.startsWith("/cv/")) {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        route.endsWith("ru") ? "Александр Однаков" : "Aleksandr Odnakov",
      );
      await expect(
        page.getByRole("heading", {
          name: route.endsWith("ru") ? "Опыт" : "Experience",
          exact: true,
        }),
      ).toBeVisible();
    } else if (route === "/legacy/") {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Aleksandr Odnakov");
      await expect(
        page.getByRole("link", { name: "Open old archive", exact: true }),
      ).toHaveAttribute("href", "/legacy/archive/projects/");
    } else if (route === "/legacy/archive/projects/") {
      await expect(page.locator("body")).toContainText("ooodnakov");
    } else if (route.startsWith("/legacy/archive/")) {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    } else {
      await expect(page.locator(".xterm-screen")).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", route === "/ru" ? "ru" : "en");
    }
    expect(errors).toEqual([]);
  });
}

test("production legacy files and all archive redirects are served", async ({ request }) => {
  for (const route of ["/cv-pdf/en", "/cv-pdf/ru"]) {
    const response = await request.get(route);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  const vcard = await request.get("/vcard/828869858");
  expect(vcard.status()).toBe(200);
  expect(vcard.headers()["content-type"]).toContain("text/vcard");
  expect(await vcard.text()).toContain("BEGIN:VCARD");

  for (const [from, to] of [
    ["/legacy/projects", "/legacy/archive/projects/"],
    ["/projects", "/legacy/archive/projects/"],
    ["/events", "/legacy/archive/events/"],
    ["/gallery", "/legacy/archive/gallery/"],
    ["/counter", "/legacy/archive/counter/"],
    ["/video", "/legacy/archive/video/"],
    ["/link", "/legacy/archive/link/"],
    ["/files", "/legacy/archive/files/"],
    ["/archive", "/legacy/"],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers().location).toBe(to);
  }
});
