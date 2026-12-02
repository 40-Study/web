/** Khối "Hôm nay" của lịch giảng dạy: "Vào phòng" cho buổi lớp có phòng live (T-15 .. kết thúc + 15), cạnh "Điểm danh". */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";
import { TeacherScheduleOverview } from "./teacher-schedule-overview";

const occurrence = (over: Record<string, unknown> = {}) => ({
  id: "class-session-s1",
  classId: "c1",
  className: "Lớp ReactJS K12",
  start: new Date(2026, 11, 2, 19, 0),
  end: new Date(2026, 11, 2, 21, 0),
  liveRoom: { sessionId: "room-1", status: "scheduled" },
  ...over,
});

const today = (now: Date, classToday: ReturnType<typeof occurrence>[]): TeacherScheduleToday => ({
  now,
  classToday: classToday as TeacherScheduleToday["classToday"],
  liveToday: [],
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
});

const show = (now: Date, classToday = [occurrence()]) =>
  render(<TeacherScheduleOverview today={today(now, classToday)} stats={[]} onOpenLive={vi.fn()} />);

describe("TeacherScheduleOverview — Vào phòng", () => {
  it("trong khung giờ: 'Vào phòng' tới /rooms/:id và vẫn có 'Điểm danh'", () => {
    show(new Date(2026, 11, 2, 18, 45));
    expect(screen.getByRole("link", { name: /Vào phòng/ }).getAttribute("href")).toBe("/rooms/room-1");
    expect(screen.getByRole("link", { name: /Điểm danh/ }).getAttribute("href")).toBe("/teacher/classes/c1/attendance");
  });

  it("trước T-15 hoặc sau kết thúc + 15 phút: chỉ còn 'Điểm danh'", () => {
    const early = show(new Date(2026, 11, 2, 18, 44));
    expect(screen.queryByRole("link", { name: /Vào phòng/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Điểm danh/ })).toBeTruthy();
    early.unmount();
    show(new Date(2026, 11, 2, 21, 16));
    expect(screen.queryByRole("link", { name: /Vào phòng/ })).toBeNull();
  });

  it("buổi chưa có phòng: không có 'Vào phòng' dù đang trong giờ học", () => {
    show(new Date(2026, 11, 2, 19, 30), [occurrence({ liveRoom: undefined })]);
    expect(screen.queryByRole("link", { name: /Vào phòng/ })).toBeNull();
  });
});
