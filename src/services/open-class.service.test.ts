import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, NotFoundError } from "@/lib/errors";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { get } }));

import { openClassService } from "./open-class.service";

beforeEach(() => get.mockReset());

describe("openClassService.list", () => {
  it("gọi GET /courses/:id/open-classes và trả mảng lớp", async () => {
    get.mockResolvedValue({ data: { data: [{ id: "k1" }] } });
    await expect(openClassService.list("c1")).resolves.toEqual([{ id: "k1" }]);
    expect(get).toHaveBeenCalledWith("/courses/c1/open-classes");
  });

  it("data null (không có lớp) -> mảng rỗng", async () => {
    get.mockResolvedValue({ data: { data: null } });
    await expect(openClassService.list("c1")).resolves.toEqual([]);
  });

  it("404 (backend chưa có endpoint / khoá chưa xuất bản) -> null để UI ẩn mục lớp", async () => {
    get.mockRejectedValueOnce(new NotFoundError("nope"));
    await expect(openClassService.list("c1")).resolves.toBeNull();
  });

  it("lỗi khác (5xx) vẫn ném để UI báo 'Thử lại'", async () => {
    const boom = new ApiError(500, "UNKNOWN", "Có lỗi xảy ra");
    get.mockRejectedValueOnce(boom);
    await expect(openClassService.list("c1")).rejects.toBe(boom);
  });
});
