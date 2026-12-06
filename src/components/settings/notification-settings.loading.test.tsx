/**
 * Cài đặt thông báo đang tải: không vẽ các công tắc ở trạng thái "tắt" (rồi nhảy sang giá trị thật khi dữ liệu về),
 * mà vẽ khung chờ thay chỗ công tắc.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let state: { data: Record<string, boolean> | undefined; isLoading: boolean };

vi.mock("@/hooks/queries/use-notification-settings", () => ({
  useNotificationSettings: () => state,
  useUpdateNotificationSettings: () => ({ mutate: vi.fn() }),
}));

import { NotificationSettings } from "./notification-settings";

describe("NotificationSettings — trạng thái tải", () => {
  it("đang tải: không có công tắc nào, có khung chờ", () => {
    state = { data: undefined, isLoading: true };
    render(<NotificationSettings />);
    expect(screen.queryAllByRole("switch")).toHaveLength(0);
    expect(screen.getAllByLabelText("Đang tải").length).toBeGreaterThan(0);
  });

  it("tải xong: công tắc hiện theo giá trị thật, không còn khung chờ", () => {
    state = { data: {}, isLoading: false };
    render(<NotificationSettings />);
    expect(screen.getAllByRole("switch").length).toBeGreaterThan(0);
    expect(screen.queryAllByLabelText("Đang tải")).toHaveLength(0);
  });
});
