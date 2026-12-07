import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  settings: undefined as undefined | Array<{ event_type: string; remind_before_minutes: number[]; channels: string[]; is_enabled: boolean }>,
  isLoading: false,
  update: vi.fn(),
}));

vi.mock("@/hooks/queries/use-sessions", () => ({
  useReminderSettings: () => ({ data: state.settings, isLoading: state.isLoading }),
  useUpdateReminderSettings: () => ({ mutate: state.update, isPending: false }),
}));

import { ParentLessonReminderSetting } from "./parent-lesson-reminder-setting";

beforeEach(() => {
  state.update.mockReset();
  state.settings = undefined;
  state.isLoading = false;
});

describe("ParentLessonReminderSetting", () => {
  it("mặc định bật; tắt gửi is_enabled=false cho loại class kèm mốc phút và kênh mặc định", () => {
    state.settings = [{ event_type: "class", remind_before_minutes: [15], channels: ["in_app"], is_enabled: true }];
    render(<ParentLessonReminderSetting />);
    const toggle = screen.getByRole("switch", { name: "Nhắc lịch học của con" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(state.update).toHaveBeenCalledWith({
      event_type: "class",
      remind_before_minutes: [15],
      channels: ["in_app"],
      is_enabled: false,
    });
  });

  it("giữ nguyên các mốc phút đã lưu khi bật lại; chưa có dòng lưu thì dùng mặc định 15 phút", () => {
    state.settings = [{ event_type: "class", remind_before_minutes: [15, 60], channels: ["push"], is_enabled: false }];
    const { unmount } = render(<ParentLessonReminderSetting />);
    const toggle = screen.getByRole("switch", { name: "Nhắc lịch học của con" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    expect(state.update).toHaveBeenLastCalledWith({ event_type: "class", remind_before_minutes: [15, 60], channels: ["push"], is_enabled: true });
    unmount();

    state.settings = [];
    render(<ParentLessonReminderSetting />);
    fireEvent.click(screen.getByRole("switch", { name: "Nhắc lịch học của con" }));
    expect(state.update).toHaveBeenLastCalledWith({ event_type: "class", remind_before_minutes: [15], channels: ["in_app"], is_enabled: false });
  });

  it("đang tải: hiện skeleton, chưa có công tắc", () => {
    state.isLoading = true;
    render(<ParentLessonReminderSetting />);
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
