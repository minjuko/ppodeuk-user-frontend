import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { expect, test } from "@playwright/test";

const carwashId = 108;
const apiPrefix = `/api/open/carwashes/${carwashId}/`;

const settleCarwashRequests = async (pendingRequests) => {
  await expect.poll(() => pendingRequests.size).toBe(0);
};

const cacheSnapshot = async (page) =>
  page.evaluate(() => {
    return window.__ppodeukQueryClient
      .getQueryCache()
      .getAll()
      .filter(
        (query) =>
          query.queryKey[0] === "carwashes" && query.queryKey[1] === 108,
      )
      .map((query) => ({
        key: query.queryKey,
        dataUpdatedAt: query.state.dataUpdatedAt,
        status: query.state.status,
        fetchStatus: query.state.fetchStatus,
      }));
  });

test("PP2 measurement: measures carwash queries and cache across reservation routes", async ({
  browser,
  baseURL,
}) => {
  const runs = [];

  for (let run = 1; run <= 5; run += 1) {
    const context = await browser.newContext({
      viewport: { width: 412, height: 823 },
    });
    const page = await context.newPage();
    await context.addInitScript(() => {
      localStorage.setItem("token", "Bearer portfolio-demo-token");
    });
    // Install and confirm the mock worker before measuring API activity.
    await page.goto(baseURL);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    const serviceWorkerActive = await page.evaluate(() =>
      navigator.serviceWorker.controller.scriptURL.includes(
        "mockServiceWorker.js",
      ),
    );
    expect(serviceWorkerActive).toBe(true);

    const requests = [];
    const pendingRequests = new Set();
    let stage = "detail";
    const runStartedAt = performance.now();
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith(apiPrefix)) {
        requests.push({
          path: url.pathname,
          method: request.method(),
          stage,
          startedAtMs: Math.round(performance.now() - runStartedAt),
          status: null,
          failure: null,
        });
        request.__pp13Event = requests.at(-1);
        pendingRequests.add(request);
      }
    });
    page.on("requestfinished", async (request) => {
      const event = request.__pp13Event;
      if (event) event.status = (await request.response())?.status() ?? null;
      pendingRequests.delete(request);
    });
    page.on("requestfailed", (request) => {
      const event = request.__pp13Event;
      if (event) event.failure = request.failure()?.errorText ?? "unknown";
      pendingRequests.delete(request);
    });

    const screenMs = {};
    let startedAt = performance.now();
    await page.goto(`${baseURL}/carwashdetail/${carwashId}`);
    await expect(page.locator(".carwash-detail-primary")).toBeVisible();
    await settleCarwashRequests(pendingRequests);
    screenMs.detail = Math.round(performance.now() - startedAt);
    const detailCache = await cacheSnapshot(page);

    startedAt = performance.now();
    await page.locator(".carwash-detail-primary").click();
    stage = "bay-selection";
    await expect(page.locator(".reservation-bay-card").first()).toBeVisible();
    await settleCarwashRequests(pendingRequests);
    screenMs.baySelection = Math.round(performance.now() - startedAt);
    const bayCache = await cacheSnapshot(page);

    await page.locator(".reservation-bay-date-picker button").nth(1).click();
    stage = "schedule";
    startedAt = performance.now();
    await page.locator(".reservation-bay-card").first().click();
    await expect(page.locator(".reservation-schedule-page h1")).toBeVisible();
    await settleCarwashRequests(pendingRequests);
    screenMs.schedule = Math.round(performance.now() - startedAt);
    const scheduleCache = await cacheSnapshot(page);
    expect(scheduleCache).toHaveLength(3);

    startedAt = performance.now();
    stage = "back-navigation";
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/bayselection/${carwashId}$`));
    await expect(page.locator(".reservation-bay-card").first()).toBeVisible();
    await settleCarwashRequests(pendingRequests);
    screenMs.backToBaySelection = Math.round(performance.now() - startedAt);
    const backCache = await cacheSnapshot(page);

    const apiCounts = {
      info: requests.filter((request) => request.path.endsWith("/info")).length,
      bays: requests.filter((request) => request.path.endsWith("/bays")).length,
    };
    expect(apiCounts.info + apiCounts.bays).toBeGreaterThan(0);
    runs.push({
      run,
      apiCounts,
      requestEvents: requests,
      cache: {
        detail: detailCache,
        baySelection: bayCache,
        schedule: scheduleCache,
        backToBaySelection: backCache,
      },
      screenMs,
    });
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

  if (process.env.PP2_CURRENT_OUTPUT) {
    const outputPath = resolve(process.cwd(), process.env.PP2_CURRENT_OUTPUT);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(measurement, null, 2)}\n`);
  }

  console.log("PP2 query cache measurement", JSON.stringify(measurement));
  expect(runs).toHaveLength(5);
});
