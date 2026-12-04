import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWrapper } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { BusinessApiError } from "@/services/business-request";

const svc = vi.hoisted(() => ({ dismissAlert: vi.fn(), getMyLearningStreak: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, ...svc } };
});
vi.mock("sonner", () => ({ toast }));

// eslint-disable-next-line import/first
import { useDismissAlerts, useMyLearningStreak } from "./use-student-insights";

beforeEach(() => {
  vi.clearAllMocks();
  svc.getMyLearningStreak.mockResolvedValue({ current_streak: 3 });
});

describe("useDismissAlerts", () => {
  it("cảnh báo đã đóng giữa chừng (409 STUDENT_ALERT_NOT_OPEN) coi như đã gỡ", async () => {
    svc.dismissAlert
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new BusinessApiError(409, "STUDENT_ALERT_NOT_OPEN", "Cảnh báo này đã đóng."));
    const { result } = renderHook(() => useDismissAlerts(), { wrapper: createWrapper() });
    await result.current.mutateAsync({ alertIds: ["a1", "a2"], note: "ok" });
    expect(svc.dismissAlert).toHaveBeenCalledWith("a1", "ok");
    expect(svc.dismissAlert).toHaveBeenCalledWith("a2", "ok");
    expect(toast.success).toHaveBeenCalled();
  });

  it("lỗi khác (409 lớp lưu trữ) báo toast tiếng Việt", async () => {
    svc.dismissAlert.mockRejectedValue(new BusinessApiError(409, "CLASS_ARCHIVED", "x"));
    const { result } = renderHook(() => useDismissAlerts(), { wrapper: createWrapper() });
    await expect(result.current.mutateAsync({ alertIds: ["a1"] })).rejects.toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith("Lớp đã lưu trữ nên không thay đổi được.");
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
