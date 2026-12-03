import { expect, test } from "@playwright/test";

const carwashId = 108;
const apiPrefix = `/api/open/carwashes/${carwashId}/`;

const settleCarwashQueries = async (page) =>
  page.waitForFunction(() => window.__ppodeukQueryClient.isFetching() === 0);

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
    const requests = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith(apiPrefix)) requests.push(url.pathname);
    });

    const screenMs = {};
    let startedAt = performance.now();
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
    await settleCarwashQueries(page);
    screenMs.detail = Math.round(performance.now() - startedAt);
    const detailCache = await cacheSnapshot(page);

    startedAt = performance.now();
    await page.locator(".carwash-detail-primary").click();
    await expect(page.locator(".reservation-bay-card").first()).toBeVisible();
    await settleCarwashQueries(page);
    screenMs.baySelection = Math.round(performance.now() - startedAt);
    const bayCache = await cacheSnapshot(page);

    await page.locator(".reservation-bay-date-picker button").nth(1).click();
    startedAt = performance.now();
    await page.locator(".reservation-bay-card").first().click();
    await expect(page.locator(".reservation-schedule-page h1")).toBeVisible();
    await settleCarwashQueries(page);
    screenMs.schedule = Math.round(performance.now() - startedAt);
    const scheduleCache = await cacheSnapshot(page);
    expect(scheduleCache).toHaveLength(3);

    startedAt = performance.now();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/bayselection/${carwashId}$`));
    await expect(page.locator(".reservation-bay-card").first()).toBeVisible();
    await settleCarwashQueries(page);
    screenMs.backToBaySelection = Math.round(performance.now() - startedAt);
    const backCache = await cacheSnapshot(page);

    const apiCounts = {
      info: requests.filter((path) => path.endsWith("/info")).length,
      bays: requests.filter((path) => path.endsWith("/bays")).length,
    };
    expect(apiCounts.info + apiCounts.bays).toBeGreaterThan(0);
    runs.push({
      run,
      apiCounts,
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

  console.log(
    "PP2 query cache measurement",
    JSON.stringify({
      viewport: { width: 412, height: 823 },
      fixtureConfirmed: true,
      runs,
    }),
  );
  expect(runs).toHaveLength(5);
});
