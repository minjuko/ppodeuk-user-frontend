import { describe, expect, it, vi } from "vitest";
import { instance } from "./instance";
import { calculatePayment, carwashQueryKeys } from "./carwashes";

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

describe("carwash query keys", () => {
  it("normalizes numeric and string IDs for shared resources", () => {
    expect(carwashQueryKeys.info("108")).toEqual(carwashQueryKeys.info(108));
  });

  it("does not share query keys between different carwashes", () => {
    expect(carwashQueryKeys.info(108)).not.toEqual(carwashQueryKeys.info(109));
    expect(carwashQueryKeys.baySelection(108)).not.toEqual(
      carwashQueryKeys.baySelection(109),
    );
  });

  it("keeps bay selection and schedule availability in separate cache scopes", () => {
    expect(carwashQueryKeys.baySelection(108)).not.toEqual(
      carwashQueryKeys.scheduleAvailability(108),
    );
  });
});
