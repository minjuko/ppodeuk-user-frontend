import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { expect, test } from "@playwright/test";

const carwashId = 108;
const apiPrefix = `/api/open/carwashes/${carwashId}/`;

test("2023 team code comparison: reservation route API requests", async ({
  browser,
  baseURL,
}) => {
  const historicalBaseURL = process.env.PP2_BASE_URL;
  const isHistorical = Boolean(historicalBaseURL);
  const runs = [];

  for (let run = 1; run <= 5; run += 1) {
    const context = await browser.newContext({
      viewport: { width: 412, height: 823 },
      serviceWorkers: isHistorical ? "block" : "allow",
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("token", "Bearer portfolio-demo-token");
    });
    const requests = [];
    const pending = new Set();
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith(apiPrefix)) {
        requests.push(url.pathname);
        pending.add(request);
      }
    });
    page.on("requestfinished", (request) => pending.delete(request));
    page.on("requestfailed", (request) => pending.delete(request));

    await page.route("**/api/open/carwashes/108/info", (route) =>
      route.fulfill({
        json: {
          success: true,
          response: {
            id: 108,
            name: "프리미엄터치세차",
            rate: 4.7,
            reviewCnt: 3,
            bayCnt: 2,
            optime: {
              weekday: { start: "09:00", end: "21:00" },
              weekend: { start: "09:00", end: "21:00" },
            },
            locationDTO: { address: "광주광역시 동구 문화전당로 35" },
            keywordIdList: [8, 12, 14],
            description: "고정된 팀 코드 비교 fixture",
            tel: "062-000-0108",
            imageFileList: [{ url: "/CarwashDetail/CarwashImgNotFound.png" }],
          },
        },
      }),
    );
    await page.route("**/api/open/carwashes/108/bays", (route) =>
      route.fulfill({
        json: {
          success: true,
          response: {
            bayList: [
              { bayId: 1081, bayNo: 1, bayBookedTimeList: [] },
              { bayId: 1082, bayNo: 2, bayBookedTimeList: [] },
            ],
          },
        },
      }),
    );

    await page.goto(
      `${historicalBaseURL ?? baseURL}/carwashdetail/${carwashId}`,
    );
    await expect(
      page.getByRole("heading", { name: "프리미엄터치세차" }),
    ).toBeVisible();
    await expect.poll(() => pending.size).toBe(0);
    await (isHistorical
      ? page.getByRole("button", { name: "예약하러 가기" })
      : page.locator(".carwash-detail-primary")
    ).click();
    await expect(
      page.getByRole("heading", { name: /베이 선택/ }),
    ).toBeVisible();
    await (isHistorical
      ? page.getByText("베이 1", { exact: true })
      : page.locator(".reservation-bay-card").first()
    ).waitFor();
    await expect.poll(() => pending.size).toBe(0);
    if (!isHistorical) {
      await page.locator(".reservation-bay-date-picker button").nth(1).click();
    }
    await (isHistorical
      ? page.getByText("베이 1", { exact: true })
      : page.locator(".reservation-bay-card").first()
    ).click();
    await (isHistorical
      ? page.getByRole("heading", { name: /베이 1/ })
      : page.locator(".reservation-schedule-page h1")
    ).waitFor();
    await expect.poll(() => pending.size).toBe(0);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/bayselection/${carwashId}$`));
    await (isHistorical
      ? page.getByText("베이 1", { exact: true })
      : page.locator(".reservation-bay-card").first()
    ).waitFor();
    await expect.poll(() => pending.size).toBe(0);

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
    sourceSha:
      process.env.PP2_SOURCE_SHA ??
      (isHistorical
        ? null
        : execFileSync("git", ["rev-parse", "HEAD"], {
            encoding: "utf8",
          }).trim()),
    targetMode: isHistorical ? "historical-2023" : "current-preview",
    targetSource: isHistorical ? "PP2_BASE_URL" : "Playwright baseURL",
    nodeVersion: process.version,
    browserVersion: browser.version(),
    viewport: { width: 412, height: 823 },
    fixtureConfirmed: true,
    scenario:
      "carwash detail -> bay selection -> schedule -> browser back to bay selection",
    runs,
  };

  if (process.env.PP2_TEAM_OUTPUT) {
    const outputPath = resolve(process.cwd(), process.env.PP2_TEAM_OUTPUT);
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(measurement, null, 2)}\n`);
  }

  console.log("2023 team comparison", JSON.stringify(measurement));
  expect(runs).toHaveLength(5);
});
