import { beforeEach, describe, expect, it, vi } from "vitest";

const businessRequest = vi.hoisted(() => vi.fn());
vi.mock("./business-request", () => ({ businessRequest }));
vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn(), delete: vi.fn() } }));

import { cartService } from "./cart.service";

beforeEach(() => {
  businessRequest.mockReset();
  businessRequest.mockResolvedValue({ id: "ci-1", course_id: "c1" });
});

describe("cartService — chọn lớp", () => {
  it("addToCart không lớp: body cũ { course_id }", async () => {
    await cartService.addToCart("c1");
    expect(businessRequest).toHaveBeenCalledWith({ method: "POST", url: "/cart", data: { course_id: "c1" } });
  });

  it("addToCart kèm lớp: body { course_id, class_id }", async () => {
    await cartService.addToCart("c1", "k1");
    expect(businessRequest).toHaveBeenCalledWith({ method: "POST", url: "/cart", data: { course_id: "c1", class_id: "k1" } });
  });

  it("setClass: PUT /cart/:courseId/class { class_id }", async () => {
    await cartService.setClass("c1", "k2");
    expect(businessRequest).toHaveBeenCalledWith({ method: "PUT", url: "/cart/c1/class", data: { class_id: "k2" } });
  });

  it("setClass(null): gửi class_id null để bỏ chọn", async () => {
    await cartService.setClass("c1", null);
    expect(businessRequest).toHaveBeenCalledWith({ method: "PUT", url: "/cart/c1/class", data: { class_id: null } });
  });
});
