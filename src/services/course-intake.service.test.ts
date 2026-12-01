import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, NotFoundError } from "@/lib/errors";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api: http }));

import { courseIntakeService } from "./course-intake.service";

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
  http.delete.mockReset();
});

describe("courseIntakeService", () => {
  it("get: GET /courses/:id/intake-subscription trả subscribed", async () => {
    http.get.mockResolvedValue({ data: { data: { subscribed: true } } });
    await expect(courseIntakeService.get("c1")).resolves.toBe(true);
    expect(http.get).toHaveBeenCalledWith("/courses/c1/intake-subscription");
  });

  it("get: 404 (backend chưa có endpoint) -> null để UI ẩn nút đăng ký", async () => {
    http.get.mockRejectedValueOnce(new NotFoundError("nope"));
    await expect(courseIntakeService.get("c1")).resolves.toBeNull();
  });

  it("get: lỗi khác (5xx) vẫn ném", async () => {
    const boom = new ApiError(500, "UNKNOWN", "Có lỗi xảy ra");
    http.get.mockRejectedValueOnce(boom);
    await expect(courseIntakeService.get("c1")).rejects.toBe(boom);
  });

  it("subscribe: POST cùng đường dẫn -> true", async () => {
    http.post.mockResolvedValue({ data: { data: { subscribed: true } } });
    await expect(courseIntakeService.subscribe("c1")).resolves.toBe(true);
    expect(http.post).toHaveBeenCalledWith("/courses/c1/intake-subscription");
  });

  it("unsubscribe: DELETE cùng đường dẫn -> false", async () => {
    http.delete.mockResolvedValue({ data: { data: { subscribed: false } } });
    await expect(courseIntakeService.unsubscribe("c1")).resolves.toBe(false);
    expect(http.delete).toHaveBeenCalledWith("/courses/c1/intake-subscription");
  });
});
