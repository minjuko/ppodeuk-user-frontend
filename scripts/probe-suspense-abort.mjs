import http from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const previewOrigin = process.env.PREVIEW_ORIGIN || "http://localhost:4173";
const apiPort = Number(process.env.PROBE_API_PORT || 8099);
const delayMs = Number(process.env.PROBE_DELAY_MS || 1800);
const lockfile = JSON.parse(
  await readFile(new URL("../package-lock.json", import.meta.url), "utf8"),
);
const queryLibraryVersion =
  lockfile.packages["node_modules/@tanstack/react-query"].version;
const started = [];
const completed = [];
const aborted = [];

const server = http.createServer((request, response) => {
  response.setHeader("Access-Control-Allow-Origin", previewOrigin);
  response.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Authorization");
  if (request.method === "OPTIONS") {
    response.writeHead(204).end();
    return;
  }

  const entry = { path: request.url, startedAt: Date.now() };
  if (request.url === "/api/common/member/info") {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ response: { name: "Abort probe user" } }));
    return;
  }
  started.push(entry);
  request.on("aborted", () => aborted.push(entry.path));
  response.on("close", () => {
    if (!response.writableFinished && !aborted.includes(entry.path)) {
      aborted.push(entry.path);
    }
  });

  const payload = request.url.endsWith("/info")
    ? {
        data: {
          response: {
            name: "Abort probe wash",
            optime: {
              weekday: { start: "09:00", end: "18:00" },
              weekend: { start: "09:00", end: "18:00" },
            },
          },
        },
      }
    : {
        data: {
          response: {
            bayList: [{ bayId: 1081, bayNo: 1, bayBookedTimeList: [] }],
          },
        },
      };

  setTimeout(() => {
    if (response.destroyed) return;
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(payload), () => completed.push(entry.path));
  }, delayMs);
});

const waitFor = async (condition, timeoutMs = 5000) => {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() >= deadline)
      throw new Error("Timed out waiting for probe condition");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

const navigateSpa = async (page, path) => {
  await page.evaluate((nextPath) => {
    const currentState = window.history.state || {};
    window.history.pushState(
      {
        ...currentState,
        idx: (currentState.idx || 0) + 1,
        key: `abort-probe-${Date.now()}`,
        usr: null,
      },
      "",
      nextPath,
    );
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: history.state }),
    );
  }, path);
};

await new Promise((resolve) => server.listen(apiPort, "127.0.0.1", resolve));
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("token", "Bearer local-abort-probe");
  });
  const browserFailures = [];
  const browserErrors = [];
  page.on("requestfailed", (request) => {
    if (request.url().includes(`/api/open/carwashes/108/`)) {
      browserFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
    }
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  const navigation = await page.goto(`${previewOrigin}/login`, {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("heading", { name: "로그인" }).waitFor();
  await navigateSpa(page, "/schedule/108/1081");
  await page.waitForTimeout(1500);
  try {
    await waitFor(() => started.length >= 2);
  } catch (error) {
    console.error(
      JSON.stringify({
        status: navigation?.status(),
        url: page.url(),
        body: await page.locator("body").innerText(),
        resources: await page.evaluate(() =>
          performance.getEntriesByType("resource").map((entry) => entry.name),
        ),
        started,
        browserFailures,
        browserErrors,
      }),
    );
    throw error;
  }
  const requested = started.map(({ path }) => path);
  await navigateSpa(page, "/login");
  await new Promise((resolve) => setTimeout(resolve, delayMs + 250));

  const result = {
    queryLibraryVersion,
    delayMs,
    requested,
    browserFailures,
    serverCompleted: completed,
    serverAborted: aborted,
    actualAbortObserved: browserFailures.length > 0 || aborted.length > 0,
  };
  console.log(JSON.stringify(result, null, 2));
  if (requested.length < 2)
    throw new Error("Both delayed query requests were not observed");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
