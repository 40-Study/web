/** Khối số liệu của lịch giảng dạy: lúc lịch còn đang tải lần đầu không được hiện "0 giờ / 0 buổi" như số thật. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";
import { TeacherScheduleOverview } from "./teacher-schedule-overview";

const today: TeacherScheduleToday = {
  now: new Date(2026, 11, 2, 9, 0),
  classToday: [],
  liveToday: [],
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
};
const stats = [
  { key: "hours", label: "Giờ dạy trong khoảng đang xem", shortLabel: "Giờ dạy", value: "0 giờ" },
  { key: "sessions", label: "Số buổi trong khoảng đang xem", shortLabel: "Số buổi", value: "0 buổi" },
];

describe("TeacherScheduleOverview — số liệu khi đang tải", () => {
  it("đang tải: hiện khung chờ, chưa hiện giá trị 0", () => {
    render(<TeacherScheduleOverview today={today} stats={stats} statsLoading onOpenLive={vi.fn()} />);
    expect(screen.queryByText("0 giờ")).toBeNull();
    expect(screen.queryByText("0 buổi")).toBeNull();
    expect(screen.getAllByLabelText("Đang tải số liệu")).toHaveLength(2);
  });

  it("tải xong: hiện đúng giá trị", () => {
    render(<TeacherScheduleOverview today={today} stats={stats} onOpenLive={vi.fn()} />);
    expect(screen.getByText("0 giờ")).toBeTruthy();
    expect(screen.getByText("0 buổi")).toBeTruthy();
    expect(screen.queryByLabelText("Đang tải số liệu")).toBeNull();
  });
});
