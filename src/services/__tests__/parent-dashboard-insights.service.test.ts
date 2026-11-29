/**
 * G6/G7/G8: route đọc mới của phụ huynh. Đường dẫn + tham số + cách bóc envelope phải khớp backend #163
 * (internal/router/parent_dashboard_router.go, internal/dto/parent_child_*_dto.go) và contract C1 (focus, ai-report).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { parentDashboardService } from "@/services/parent-dashboard.service";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";

beforeEach(() => resetMockApi());

describe("parentDashboardService — route mới", () => {
  it("assignments: không lọc thì không gửi status (giữ request cũ), có lọc thì gửi ?status=", async () => {
    mockApi.get.mockResolvedValue(envelope({ assignments: [], stats: {}, total: 0, page: 1, page_size: 20 }));
    await parentDashboardService.getChildAssignments("c1");
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/assignments", {
      params: { page: 1, page_size: 20 },
    });
    await parentDashboardService.getChildAssignments("c1", 1, 20, "overdue");
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/assignments", {
      params: { page: 1, page_size: 20, status: "overdue" },
    });
  });

  it("chi tiết bài tập và lớp theo id", async () => {
    mockApi.get.mockResolvedValue(envelope({ id: "a1", submission: null }));
    expect(await parentDashboardService.getChildAssignment("c1", "a1")).toEqual({ id: "a1", submission: null });
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/assignments/a1");

    mockApi.get.mockResolvedValue(envelope({ items: [{ id: "k1" }], total: 1, page: 1, page_size: 20 }));
    expect((await parentDashboardService.getChildClasses("c1")).items).toEqual([{ id: "k1" }]);
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/classes", { params: { page: 1, page_size: 20 } });

    mockApi.get.mockResolvedValue(envelope({ id: "k1", teacher: null }));
    await parentDashboardService.getChildClass("c1", "k1");
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/classes/k1");
  });

  it("insights, focus, ai-report gửi ?period=; gợi ý khoá bóc data.items", async () => {
    mockApi.get.mockResolvedValue(envelope({ period: "month", series: [] }));
    expect((await parentDashboardService.getChildInsights("c1", "month")).period).toBe("month");
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/insights", { params: { period: "month" } });

    await parentDashboardService.getChildFocus("c1", "week");
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/focus", { params: { period: "week" } });

    await parentDashboardService.getChildAiReport("c1", "week");
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/ai-report", { params: { period: "week" } });

    mockApi.get.mockResolvedValue(envelope({ items: [{ id: "co1", slug: "go", reason: "Hợp với lớp Go" }] }));
    expect(await parentDashboardService.getChildRecommendedCourses("c1")).toEqual([
      { id: "co1", slug: "go", reason: "Hợp với lớp Go" },
    ]);
    expect(mockApi.get).toHaveBeenLastCalledWith("/parent/children/c1/recommended-courses", { params: { limit: 6 } });
  });
});
