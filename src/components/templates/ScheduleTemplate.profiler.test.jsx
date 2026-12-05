import { Profiler } from "react";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ScheduleTemplate from "./ScheduleTemplate";
import { SET_CARWASH_ID } from "../../store/action";

const { dispatch, records, persistedIds } = vi.hoisted(() => ({
  dispatch: vi.fn(),
  records: [],
  persistedIds: { carwashId: null, bayId: null },
}));

vi.mock("react-redux", () => ({
  useDispatch: () => dispatch,
  useSelector: (selector) =>
    selector({
      reservationProcess: {
        selectedCarwashId: persistedIds.carwashId,
        selectedBayId: persistedIds.bayId,
      },
    }),
}));
vi.mock("../feedback/ToastProvider", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useSuspenseQueries: () => [
    {
      data: {
        data: {
          response: {
            name: "Profiler fixture",
            optime: {
              weekday: { start: "09:00", end: "18:00" },
              weekend: { start: "09:00", end: "18:00" },
            },
          },
        },
      },
    },
    {
      data: {
        data: {
          response: {
            bayList: [{ bayId: 7, bayNo: 1, bayBookedTimeList: [] }],
          },
        },
      },
    },
  ],
}));

vi.mock("../molecules/TimePicker", async (importOriginal) => {
  const React = await import("react");
  const actual = await importOriginal();
  return {
    default: (props) => (
      <React.Profiler id="TimePicker" onRender={record}>
        <actual.default {...props} />
      </React.Profiler>
    ),
  };
});
vi.mock("../molecules/DurationPicker", async (importOriginal) => {
  const React = await import("react");
  const actual = await importOriginal();
  return {
    default: (props) => (
      <React.Profiler id="DurationPicker" onRender={record}>
        <actual.default {...props} />
      </React.Profiler>
    ),
  };
});

function record(
  id,
  phase,
  actualDuration,
  baseDuration,
  startTime,
  commitTime,
) {
  records.push({
    id,
    phase,
    actualDuration,
    baseDuration,
    startTime,
    commitTime,
  });
}

describe("ScheduleTemplate React Profiler (development/jsdom only)", () => {
  beforeAll(() => {
    vi.stubEnv("TZ", "Asia/Seoul");
  });
  beforeEach(() => {
    records.length = 0;
    persistedIds.carwashId = null;
    persistedIds.bayId = null;
  });

  it("records picker commits through date, start-time, and duration changes", async () => {
    for (let run = 0; run < 5; run += 1) {
      const view = render(
        <Profiler id="ScheduleTemplate" onRender={record}>
          <MemoryRouter initialEntries={["/schedule/3/7?demoDate=2099-08-11"]}>
            <ScheduleTemplate carwashId="3" bayId="7" />
          </MemoryRouter>
        </Profiler>,
      );
      await waitFor(() =>
        expect(dispatch).toHaveBeenCalledWith({
          type: SET_CARWASH_ID,
          payload: 3,
        }),
      );
      fireEvent.click(
        document.querySelector(
          ".reservation-schedule-date-picker button:nth-child(2)",
        ),
      );
      fireEvent.click(
        document.querySelector(".schedule-time-slots button:not([disabled])"),
      );
      fireEvent.click(
        document.querySelector(
          ".schedule-duration-options button:not([disabled])",
        ),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("heading", { name: /Profiler fixture/ }),
        ).toBeInTheDocument(),
      );
      view.unmount();
    }

    expect(records.length).toBeGreaterThan(0);
    expect(records.some(({ id }) => id === "TimePicker")).toBe(true);
    expect(records.some(({ id }) => id === "DurationPicker")).toBe(true);
    expect(records.some(({ id }) => id === "ScheduleTemplate")).toBe(true);
    const totals = Object.fromEntries(
      ["ScheduleTemplate", "TimePicker", "DurationPicker"].map((id) => {
        const subset = records.filter((row) => row.id === id);
        return [
          id,
          {
            commits: subset.length,
            actualDurationMs: Number(
              subset
                .reduce((sum, row) => sum + row.actualDuration, 0)
                .toFixed(3),
            ),
            baseDurationMs: Number(
              subset.reduce((sum, row) => sum + row.baseDuration, 0).toFixed(3),
            ),
            phases: subset.reduce(
              (result, row) => ({
                ...result,
                [row.phase]: (result[row.phase] ?? 0) + 1,
              }),
              {},
            ),
          },
        ];
      }),
    );
    const summary = {
      schemaVersion: 1,
      recordedAt: new Date().toISOString(),
      sourceSha: null,
      environment:
        "Vitest development React + jsdom; StrictMode disabled; not browser layout or production",
      scenario: "mount -> date change -> start time select -> duration select",
      repeats: 5,
      totals,
      interpretation:
        "Profiler commit durations cover React render work only. jsdom has no browser layout/paint cost. Timer slot count is modest, Redux selectors read scalar IDs, and measured picker work did not justify memoization or selector restructuring.",
    };
    const outputPath = process.env.PP2_PROFILER_OUTPUT;
    if (outputPath) {
      summary.sourceSha =
        process.env.PP2_PROFILER_SOURCE_SHA ??
        execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      summary.executionMode = "explicit-profiler-measurement";
      const resolvedOutputPath = resolve(process.cwd(), outputPath);
      mkdirSync(dirname(resolvedOutputPath), { recursive: true });
      writeFileSync(
        resolvedOutputPath,
        `${JSON.stringify(summary, null, 2)}\n`,
      );
    }
    console.log(JSON.stringify(summary, null, 2));
  });
});
