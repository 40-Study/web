/**
 * Khối "Hôm nay" của học viên: nút theo trạng thái (Check-in trong cửa sổ quanh giờ học, Vào lớp live khi đang live,
 * Làm bài cho bài đến hạn), thẻ trống ở trang chủ. Đồng hồ ghim bằng fake timers.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Src = { data: unknown; isPending?: boolean; isError?: boolean; refetch?: () => void };
let timetable: Src;
let live: Src;
let assignments: Src;

vi.mock("@/hooks/queries/use-class-schedule", () => ({ useMyTimetableEntries: () => ({ isPending: false, isError: false, refetch: vi.fn(), ...timetable }) }));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => ({ isError: false, refetch: vi.fn(), ...live }) }));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useMyAttendances: () => ({ data: { attendances: [] } }),
  useCheckIn: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckOut: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ isError: false, refetch: vi.fn(), ...assignments }) }));

import { StudentTodayWidget } from "./student-today-widget";

const session = (over: Record<string, unknown>) => ({
  class_name: "Lớp ReactJS K12",
  class_id: "c1",
  day_of_week: 3,
  start_time: "19:00",
  end_time: "21:00",
  status: "scheduled",
  session_id: "s36",
  date: "2026-12-02",
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  timetable = { data: { entries: [session({})], cancelled: [] } };
  live = { data: { sessions: [] } };
  assignments = { data: [] };
});
afterEach(() => vi.useRealTimers());

describe("StudentTodayWidget", () => {
  it("trước cửa sổ check-in: hiện giờ mở, chưa có nút Check-in", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z")); // 15:00 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText(/Lớp ReactJS K12/)).toBeTruthy();
    expect(screen.getByText("Check-in từ 18:30")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
  });

  it("trong cửa sổ: nút Check-in", () => {
    vi.setSystemTime(new Date("2026-12-02T11:45:00Z")); // 18:45 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("button", { name: "Check-in" })).toBeTruthy();
  });

  it("buổi live đang diễn ra: 'Vào lớp live' trỏ tới phòng; bài hạn hôm nay: 'Làm bài' với 'Hạn 22:04'", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l1", title: "Ôn tập", status: "live", class_id: "c1", scheduled_at: "2026-12-02T07:30:00Z", scheduled_end_at: "2026-12-02T09:00:00Z", created_at: "" }],
      },
    };
    assignments = {
      data: [{ id: "a1", title: "Bài 1", is_published: true, start_time: "2026-11-25T00:00:00Z", end_time: "2026-12-02T15:04:00Z", allow_late_submission: false, max_late_days: 0, grace_period_minutes: 0, my_submission: null }],
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("link", { name: "Vào lớp live" }).getAttribute("href")).toBe("/rooms/l1");
    expect(screen.getByText("Hạn 22:04")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Làm bài" }).getAttribute("href")).toBe("/my-assignments");
    expect(screen.getByText("2 mục")).toBeTruthy();
  });

  it("không có gì hôm nay: trang chủ hiện thẻ trống, trang Lịch học ẩn khối", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    const { container, unmount } = render(<StudentTodayWidget />);
    expect(container.textContent).toBe("");
    unmount();
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText("Hôm nay bạn không có buổi học hay bài đến hạn.")).toBeTruthy();
  });

  it("thời khoá biểu lỗi lần đầu: không kết luận 'trống', có 'Thử lại'", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: undefined, isError: true };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByText(/không có buổi học/)).toBeNull();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
  });
});
