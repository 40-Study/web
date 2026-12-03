/** Khối "Hôm nay": buổi live lẻ 19:00-20:00 — "Mở buổi live" trước giờ, đếm phút còn lại từ 20:00, phòng đóng từ 20:15. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import type { TeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";
import { TeacherScheduleOverview } from "./teacher-schedule-overview";

const live = (status: ScheduleEvent["status"]): ScheduleEvent => ({
  id: "live-1",
  title: "Live ôn tập",
  startTime: new Date(2026, 11, 3, 19, 0).toISOString(),
  endTime: new Date(2026, 11, 3, 20, 0).toISOString(),
  type: "livestream",
  status,
  kind: "livestream",
});

const show = (now: Date, status: ScheduleEvent["status"]) => {
  const today = {
    now,
    classToday: [],
    liveToday: [live(status)],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as unknown as TeacherScheduleToday;
  return render(<TeacherScheduleOverview today={today} stats={[]} onOpenLive={vi.fn()} />);
};

describe("TeacherScheduleOverview — đóng phòng live lẻ", () => {
  it("chưa tới giờ: 'Mở buổi live'", () => {
    show(new Date(2026, 11, 3, 18, 45), "upcoming");
    expect(screen.getByRole("button", { name: /Mở buổi live/ })).toBeTruthy();
  });

  it("trước T-15: chưa có nút, báo giờ mở (backend từ chối bắt đầu sớm hơn)", () => {
    show(new Date(2026, 11, 3, 18, 44), "upcoming");
    expect(screen.queryByRole("button", { name: /Mở buổi live/ })).toBeNull();
    expect(screen.getByText("Mở từ 18:45")).toBeTruthy();
  });

  it("đang live, quá giờ kết thúc: 'Vào phòng live' kèm số phút còn lại tới lúc đóng", () => {
    show(new Date(2026, 11, 3, 20, 14), "ongoing");
    expect(screen.getByRole("link", { name: /Vào phòng live.*còn 1 phút/ }).getAttribute("href")).toBe("/rooms/live-1");
  });

  it("từ giờ kết thúc + 15 phút: không còn 'Mở buổi live'/'Vào phòng live' dù danh sách chưa tải lại", () => {
    const a = show(new Date(2026, 11, 3, 20, 15), "upcoming");
    expect(screen.queryByRole("button", { name: /Mở buổi live/ })).toBeNull();
    expect(screen.getByText("Phòng đã đóng")).toBeTruthy();
    a.unmount();
    show(new Date(2026, 11, 3, 20, 15), "ongoing");
    expect(screen.queryByRole("link", { name: /Vào phòng live/ })).toBeNull();
  });
});
