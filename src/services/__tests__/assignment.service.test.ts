/**
 * R4: GET /classes/:classId/assignments (bài tập theo lớp, dùng cho khu quản lý tổ chức và trang lớp).
 * Envelope giống GET /assignments?session_id= (raw {data,total,page,page_size}, không bọc thêm {message,data}).
 */

import { beforeEach, describe, expect, it } from "vitest";
import { vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { assignmentService } from "@/services/assignment.service";
import { mockApi, resetMockApi } from "@/test/mock-api";

beforeEach(() => resetMockApi());

describe("assignmentService.getByClass", () => {
  it("gọi đúng đường dẫn theo lớp với phân trang và trả nguyên danh sách", async () => {
    const list = { data: [{ id: "a1" }], total: 1, page: 1, page_size: 50 };
    mockApi.get.mockResolvedValue({ data: list });

    const result = await assignmentService.getByClass("class-1");

    expect(mockApi.get).toHaveBeenCalledWith("/classes/class-1/assignments", { params: { page: 1, page_size: 50 } });
    expect(result).toEqual(list);
  });

  it("truyền trang và cỡ trang tuỳ chọn", async () => {
    mockApi.get.mockResolvedValue({ data: { data: [], total: 0, page: 2, page_size: 10 } });
    await assignmentService.getByClass("class-1", 2, 10);
    expect(mockApi.get).toHaveBeenCalledWith("/classes/class-1/assignments", { params: { page: 2, page_size: 10 } });
  });
});

describe("assignmentService.getAllByClass", () => {
  const rows = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: `a${from + i}` }));

  it("đọc lần lượt các trang 100 dòng tới khi đủ total", async () => {
    mockApi.get
      .mockResolvedValueOnce({ data: { data: rows(0, 100), total: 230, page: 1, page_size: 100 } })
      .mockResolvedValueOnce({ data: { data: rows(100, 100), total: 230, page: 2, page_size: 100 } })
      .mockResolvedValueOnce({ data: { data: rows(200, 30), total: 230, page: 3, page_size: 100 } });

    const result = await assignmentService.getAllByClass("class-1");

    expect(result).toHaveLength(230);
    expect(mockApi.get).toHaveBeenCalledTimes(3);
    expect(mockApi.get).toHaveBeenLastCalledWith("/classes/class-1/assignments", { params: { page: 3, page_size: 100 } });
  });

  it("một trang là đủ thì chỉ gọi một lần", async () => {
    mockApi.get.mockResolvedValue({ data: { data: rows(0, 3), total: 3, page: 1, page_size: 100 } });
    expect(await assignmentService.getAllByClass("class-1")).toHaveLength(3);
    expect(mockApi.get).toHaveBeenCalledTimes(1);
  });
});
