import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { expect, test } from "@playwright/test";

const carwashId = 108;
const apiPrefix = `/api/open/carwashes/${carwashId}/`;

const settleCarwashRequests = async (pendingRequests) => {
  await expect.poll(() => pendingRequests.size).toBe(0);
};

test("PP2 historical baseline: reservation route API requests", async ({
  browser,
  baseURL,
}) => {
  const runs = [];

  for (let run = 1; run <= 5; run += 1) {
    const context = await browser.newContext({
      viewport: { width: 412, height: 823 },
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("token", "Bearer portfolio-demo-token");
    });
    const requests = [];
    const pendingRequests = new Set();
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith(apiPrefix)) {
        requests.push(url.pathname);
        pendingRequests.add(request);
      }
    });
    page.on("requestfinished", (request) => pendingRequests.delete(request));
    page.on("requestfailed", (request) => pendingRequests.delete(request));

    await page.goto(`${baseURL}/carwashdetail/${carwashId}`);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    const serviceWorkerActive = await page.evaluate(() =>
      navigator.serviceWorker.controller.scriptURL.includes(
        "mockServiceWorker.js",
      ),
    );
    expect(serviceWorkerActive).toBe(true);
    await expect(page.locator(".carwash-detail-primary")).toBeVisible();
    await settleCarwashRequests(pendingRequests);

    await page.locator(".carwash-detail-primary").click();
    await expect(page.locator(".reservation-bay-card").first()).toBeVisible();
    await settleCarwashRequests(pendingRequests);

    await page.locator(".reservation-bay-date-picker button").nth(1).click();
    await page.locator(".reservation-bay-card").first().click();
    await expect(page.locator(".reservation-schedule-page h1")).toBeVisible();
    await settleCarwashRequests(pendingRequests);

    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/bayselection/${carwashId}$`));
    await expect(page.locator(".reservation-bay-card").first()).toBeVisible();
    await settleCarwashRequests(pendingRequests);

    const apiCounts = {
      info: requests.filter((path) => path.endsWith("/info")).length,
      bays: requests.filter((path) => path.endsWith("/bays")).length,
    };
    runs.push({ run, apiCounts });
    await context.close();
  }

  const measurement = {
    schemaVersion: 1,
    recordedAt: new Date().toISOString(),
    sourceSha: process.env.PP2_SOURCE_SHA ?? null,
    nodeVersion: process.version,
    browserVersion: browser.version(),
    viewport: { width: 412, height: 823 },
    fixtureConfirmed: true,
    scenario:
      "carwash detail -> bay selection -> schedule -> browser back to bay selection",
    runs,
  };

  if (process.env.PP2_OUTPUT) {
    const outputPath = resolve(process.cwd(), process.env.PP2_OUTPUT);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(measurement, null, 2)}\n`);
  }

  console.log("PP2 historical baseline", JSON.stringify(measurement));
  expect(runs).toHaveLength(5);
});
