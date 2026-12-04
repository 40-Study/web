import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => vi.fn());
vi.mock("./business-request", () => ({ businessRequest: request }));

// eslint-disable-next-line import/first
import { compactParams, studentInsightService } from "./student-insight.service";

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({});
});

describe("studentInsightService", () => {
  it("bỏ tham số rỗng khỏi query (backend coi giá trị sai là 400 INVALID_INSIGHT_FILTER)", () => {
    expect(compactParams({ a: "", b: undefined, c: null, d: 0, e: "x" })).toEqual({ d: 0, e: "x" });
  });

  it("route cảnh báo: danh sách, gỡ (ghi chú tuỳ chọn), tính lại theo lớp", async () => {
    await studentInsightService.listAlerts({ status: "open", signal: "", page_size: 100 });
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/teachers/me/student-alerts",
      params: { status: "open", page_size: 100 },
    });
    await studentInsightService.dismissAlert("a1", "  ");
    expect(request).toHaveBeenLastCalledWith({ method: "POST", url: "/teachers/me/student-alerts/a1/dismiss", data: {} });
    await studentInsightService.dismissAlert("a1", " Đã gọi ");
    expect(request).toHaveBeenLastCalledWith(expect.objectContaining({ data: { note: "Đã gọi" } }));
    await studentInsightService.recompute("k1");
    expect(request).toHaveBeenLastCalledWith({
      method: "POST",
      url: "/teachers/me/student-alerts/recompute",
      params: { class_id: "k1" },
    });
  });

  it("route ngưỡng theo cấp; cấp lớp/học viên có DELETE", async () => {
    await studentInsightService.getThresholds({ scope: "teacher" });
    expect(request).toHaveBeenLastCalledWith({ method: "GET", url: "/teachers/me/alert-thresholds" });
    await studentInsightService.getThresholds({ scope: "class", classId: "k1" });
    expect(request).toHaveBeenLastCalledWith({ method: "GET", url: "/teachers/me/alert-thresholds/classes/k1" });
    await studentInsightService.deleteThresholds({ scope: "student", classId: "k1", studentId: "s1" });
    expect(request).toHaveBeenLastCalledWith({
      method: "DELETE",
      url: "/teachers/me/alert-thresholds/classes/k1/students/s1",
    });
  });

  it("hồ sơ theo tab và chuỗi ngày học", async () => {
    await studentInsightService.getAttendance("s1", { page: 2, page_size: 20 });
    expect(request).toHaveBeenLastCalledWith({
      method: "GET",
      url: "/teachers/me/student-insights/s1/attendance",
      params: { page: 2, page_size: 20 },
    });
    await studentInsightService.getMyLearningStreak();
    expect(request).toHaveBeenLastCalledWith({ method: "GET", url: "/student/learning-streak" });
  });
});
