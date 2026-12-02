/**
 * Tuỳ chọn riêng của lịch giảng dạy: tiêu đề "Lịch giảng dạy" và gộp buổi trùng giờ thành "+N". Mặc định (lịch học
 * viên, phụ huynh) giữ tiêu đề "Lịch học" và xếp hết các buổi trùng giờ.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Calendar } from "@fullcalendar/core";
import WeekCalendarGrid, { type ScheduleEvent } from "./week-calendar-grid";

/** Ghi lại instance FullCalendar để đọc tuỳ chọn thật (jsdom không có layout nên FullCalendar không vẽ nút "+N"). */
function captureCalendar(): { current?: Calendar } {
  const ref: { current?: Calendar } = {};
  const original = Calendar.prototype.render;
  vi.spyOn(Calendar.prototype, "render").mockImplementation(function (this: Calendar) {
    ref.current = this;
    return original.call(this);
  });
  return ref;
}

// 4 buổi 19:00–21:00 cùng hôm nay (lưới Tuần mặc định ở desktop chứa hôm nay).
const day = new Date();
const at = (h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).toISOString();
const OVERLAP: ScheduleEvent[] = [1, 2, 3, 4].map((n) => ({
  id: `e-${n}`,
  title: `Lớp ${n}`,
  startTime: at(19),
  endTime: at(21),
  type: "video",
  status: "upcoming",
  kind: "class-session",
}));

// CalendarEventCard đo kích thước bằng ResizeObserver; jsdom không có.
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("WeekCalendarGrid — tiêu đề và buổi trùng giờ", () => {
  it("mặc định: tiêu đề 'Lịch học', không gộp buổi trùng giờ", () => {
    const calendar = captureCalendar();
    render(<WeekCalendarGrid events={OVERLAP} />);
    expect(screen.getByRole("heading", { level: 1, name: "Lịch học" })).toBeTruthy();
    expect(calendar.current?.getOption("eventMaxStack")).toBeUndefined();
  });

  it("heading + eventMaxStack={2}: tiêu đề 'Lịch giảng dạy', FullCalendar nhận eventMaxStack=2 (hiện tối đa 2 buổi trùng giờ + '+N')", () => {
    const calendar = captureCalendar();
    render(<WeekCalendarGrid events={OVERLAP} heading="Lịch giảng dạy" eventMaxStack={2} />);
    expect(screen.getByRole("heading", { level: 1, name: "Lịch giảng dạy" })).toBeTruthy();
    expect(calendar.current?.getOption("eventMaxStack")).toBe(2);
  });
});
