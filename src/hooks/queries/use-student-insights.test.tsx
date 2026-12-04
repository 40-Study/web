import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWrapper } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { BusinessApiError } from "@/services/business-request";

const svc = vi.hoisted(() => ({ dismissAlert: vi.fn(), listAlerts: vi.fn(), getMyLearningStreak: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, ...svc } };
});
vi.mock("sonner", () => ({ toast }));

// eslint-disable-next-line import/first
import { summarizeDismiss, useDismissAlerts, useMyLearningStreak } from "./use-student-insights";

beforeEach(() => {
  vi.clearAllMocks();
  svc.getMyLearningStreak.mockResolvedValue({ current_streak: 3 });
});

const openAlerts = (ids: string[]) => ({ items: ids.map((id) => ({ id })), total: ids.length, page: 1, page_size: 100 });

describe("useDismissAlerts", () => {
  it("tải lại MỌI cảnh báo mở của (học viên, lớp) — không theo bộ lọc đang xem — rồi gỡ hết", async () => {
    svc.listAlerts.mockResolvedValue(openAlerts(["a1", "a2", "a3"]));
    svc.dismissAlert.mockResolvedValue({});
    const { result } = renderHook(() => useDismissAlerts(), { wrapper: createWrapper() });
    const outcome = await result.current.mutateAsync({ studentId: "s1", classId: "k1", note: "ok" });
    expect(svc.listAlerts).toHaveBeenCalledWith({ student_id: "s1", class_id: "k1", status: "open", page_size: 100 });
    expect(svc.dismissAlert.mock.calls.map((c) => c[0])).toEqual(["a1", "a2", "a3"]);
    expect(svc.dismissAlert).toHaveBeenCalledWith("a1", "ok");
    expect(outcome).toEqual({ total: 3, succeeded: 3, failed: 0, reason: undefined });
    expect(toast.success).toHaveBeenCalled();
  });

  it("kết quả lẫn: thành công + 409 đã đóng (tính là đã gỡ) + lỗi khác → báo gỡ một phần kèm lý do", async () => {
    svc.listAlerts.mockResolvedValue(openAlerts(["a1", "a2", "a3"]));
    svc.dismissAlert
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new BusinessApiError(409, "STUDENT_ALERT_NOT_OPEN", "Cảnh báo này đã đóng."))
      .mockRejectedValueOnce(new BusinessApiError(409, "CLASS_ARCHIVED", "x"));
    const { result } = renderHook(() => useDismissAlerts(), { wrapper: createWrapper() });
    const outcome = await result.current.mutateAsync({ studentId: "s1", classId: "k1" });
    expect(outcome).toEqual({ total: 3, succeeded: 2, failed: 1, reason: "Lớp đã lưu trữ nên không thay đổi được." });
    expect(toast.error).toHaveBeenCalledWith("Đã gỡ 2/3, còn 1 chưa gỡ được: Lớp đã lưu trữ nên không thay đổi được.");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("không gỡ được cái nào: lỗi kèm lý do", async () => {
    svc.listAlerts.mockResolvedValue(openAlerts(["a1"]));
    svc.dismissAlert.mockRejectedValue(new BusinessApiError(404, "ERR_NOT_FOUND", "x"));
    const { result } = renderHook(() => useDismissAlerts(), { wrapper: createWrapper() });
    await expect(result.current.mutateAsync({ studentId: "s1", classId: "k1" })).rejects.toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith(
      "Chưa gỡ được cảnh báo nào: Không tìm thấy hoặc bạn không còn phụ trách học viên/lớp này."
    );
  });

  it("summarizeDismiss đếm 409 STUDENT_ALERT_NOT_OPEN là đã gỡ", () => {
    expect(
      summarizeDismiss([
        { status: "rejected", reason: new BusinessApiError(409, "STUDENT_ALERT_NOT_OPEN", "x") },
        { status: "fulfilled", value: {} },
      ])
    ).toEqual({ total: 2, succeeded: 2, failed: 0, reason: undefined });
  });
});

describe("useMyLearningStreak", () => {
  it("chỉ gọi API khi vai đang dùng là học sinh", async () => {
    useAuthStore.setState({ isAuthenticated: true, activeRole: "TEACHER" } as never);
    const teacher = renderHook(() => useMyLearningStreak(), { wrapper: createWrapper() });
    expect(teacher.result.current.fetchStatus).toBe("idle");
    expect(svc.getMyLearningStreak).not.toHaveBeenCalled();
    teacher.unmount();

    useAuthStore.setState({ isAuthenticated: true, activeRole: "STUDENT" } as never);
    const student = renderHook(() => useMyLearningStreak(), { wrapper: createWrapper() });
    await waitFor(() => expect(student.result.current.data).toEqual({ current_streak: 3 }));
  });
});
