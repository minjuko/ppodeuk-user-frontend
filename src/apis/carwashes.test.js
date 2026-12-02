import { describe, expect, it, vi } from "vitest";
import { instance } from "./instance";
import { calculatePayment, carwashesBays, carwashesInfo } from "./carwashes";

vi.mock("./instance", () => ({
  instance: { get: vi.fn(), post: vi.fn() },
}));

describe("payment calculation API contract", () => {
  it("posts the reservation range to the selected bay payment endpoint", () => {
    const range = {
      startTime: "2026-08-11T10:00",
      endTime: "2026-08-11T11:00",
    };

    calculatePayment(12, range);

    expect(instance.post).toHaveBeenCalledWith(
      "/api/user/carwashes/12/payment",
      range,
    );
  });
});

describe("carwash query cancellation", () => {
  it("passes TanStack Query's AbortSignal to the info request", () => {
    const controller = new AbortController();

    carwashesInfo(12, controller.signal);

    expect(instance.get).toHaveBeenCalledWith("/api/open/carwashes/12/info", {
      signal: controller.signal,
    });
  });

  it("passes TanStack Query's AbortSignal to the bay request", () => {
    const controller = new AbortController();

    carwashesBays(12, controller.signal);

    expect(instance.get).toHaveBeenCalledWith("/api/open/carwashes/12/bays", {
      signal: controller.signal,
    });
  });
});
