/**
 * N-05 (QA4 261123): phụ huynh mở Cài đặt > Thông báo từng thấy các hàng chỉ dành cho người học (chuỗi học,
 * thành tích, bảng xếp hạng). Phụ huynh chỉ còn những hàng áp dụng cho họ; học viên giữ đủ danh sách.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";

vi.mock("@/hooks/queries/use-notification-settings", () => ({
  useNotificationSettings: () => ({ data: {}, isLoading: false }),
  useUpdateNotificationSettings: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/hooks/queries/use-sessions", () => ({
  useReminderSettings: () => ({ data: [], isLoading: false }),
  useUpdateReminderSettings: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { NotificationSettings } from "./notification-settings";

const LEARNER_ONLY = ["Nhắc nhở chuỗi học", "Mở khoá thành tích", "Thay đổi bảng xếp hạng"];

afterEach(() => useAuthStore.setState({ activeRole: null }));

describe("NotificationSettings: hàng theo vai trò", () => {
  it("phụ huynh: ẩn ba hàng của người học, giữ cập nhật khoá học và khuyến mãi", () => {
    useAuthStore.setState({ activeRole: "PARENT" });
    render(<NotificationSettings />);
    for (const title of LEARNER_ONLY) expect(screen.queryByText(title)).toBeNull();
    expect(screen.getByText("Cập nhật khoá học")).toBeTruthy();
    expect(screen.getByText("Khuyến mãi & Tin tức")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Cảnh báo con mất tập trung — push" })).toBeTruthy();
    // Phụ huynh có công tắc nhắc lịch học của con (reminder_settings loại class).
    expect(screen.getByRole("switch", { name: "Nhắc lịch học của con" })).toBeTruthy();
  });

  it("học viên: đủ năm hàng", () => {
    useAuthStore.setState({ activeRole: "STUDENT" });
    render(<NotificationSettings />);
    for (const title of LEARNER_ONLY) expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByText("Cập nhật khoá học")).toBeTruthy();
    expect(screen.queryByText("Cảnh báo con mất tập trung")).toBeNull();
    expect(screen.queryByText("Nhắc lịch học của con")).toBeNull();
  });
});
