/**
 * Chú thích ở cột trái: "Ghi chú cá nhân" chỉ hiện khi lịch có ghi chú (giảng viên không có loại này).
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WeekCalendarGrid, { type ScheduleEvent } from "./week-calendar-grid";

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
});
afterEach(() => vi.unstubAllGlobals());

const day = new Date();
const at = (h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).toISOString();
const base: ScheduleEvent = { id: "e1", title: "Buổi", startTime: at(9), endTime: at(10), type: "livestream", status: "upcoming" };

describe("WeekCalendarGrid — chú thích nguồn", () => {
  it("không có ghi chú: chỉ ba nguồn của lớp", () => {
    render(<WeekCalendarGrid events={[base]} />);
    expect(screen.getByText("Lớp học trực tuyến")).toBeTruthy();
    expect(screen.getByText("Buổi học của lớp")).toBeTruthy();
    expect(screen.queryByText("Ghi chú cá nhân")).toBeNull();
  });

  it("có ghi chú: thêm mục Ghi chú cá nhân", () => {
    render(<WeekCalendarGrid events={[base, { ...base, id: "n1", type: "hybrid", kind: "personal-note" }]} />);
    expect(screen.getByText("Ghi chú cá nhân")).toBeTruthy();
  });
});
