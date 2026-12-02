/**
 * Khối "Hôm nay" của học viên: nút theo trạng thái (Check-in trong cửa sổ quanh giờ học, Check-out sau khi vào lớp,
 * "Đã điểm danh" khi xong; Vào lớp live chỉ khi đang live; Làm bài cho bài đến hạn), thẻ trống ở trang chủ.
 * Đồng hồ ghim bằng fake timers.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assignment, query, session, type Src } from "./student-today-widget.test-fixtures";

let timetable: Src;
let live: Src;
let assignments: Src;
let attendances: Src;

vi.mock("@/hooks/queries/use-class-schedule", () => ({ useMyTimetableEntries: () => query(timetable) }));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => query(live) }));
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({ useMyAssignmentList: () => query(assignments) }));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useMyAttendances: () => query(attendances),
  useCheckIn: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckOut: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { StudentTodayWidget } from "./student-today-widget";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  timetable = { data: { entries: [session()], cancelled: [] } };
  live = { data: { sessions: [] } };
  assignments = { data: [] };
  attendances = { data: { attendances: [] } };
});
afterEach(() => vi.useRealTimers());

describe("StudentTodayWidget", () => {
  it("trước cửa sổ check-in: hiện giờ mở, chưa có nút Check-in", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z")); // 15:00 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText(/Lớp ReactJS K12/)).toBeTruthy();
    expect(screen.getByText("Mở check-in lúc 18:30")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
  });

  it("trong cửa sổ: nút Check-in cao 44px trên mobile", () => {
    vi.setSystemTime(new Date("2026-12-02T11:45:00Z")); // 18:45 VN
    render(<StudentTodayWidget showEmpty />);
    const button = screen.getByRole("button", { name: "Check-in" });
    expect(button.parentElement?.className).toContain("[&_button]:min-h-[44px]");
  });

  it("qua giờ kết thúc, chưa check-in: nút 'Check-in (muộn)' (cùng cửa sổ với trang Chuyên cần)", () => {
    vi.setSystemTime(new Date("2026-12-02T14:30:00Z")); // 21:30 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("button", { name: "Check-in (muộn)" })).toBeTruthy();
  });

  it("đã check-in: nút Check-out", () => {
    vi.setSystemTime(new Date("2026-12-02T12:30:00Z")); // 19:30 VN
    attendances = { data: { attendances: [{ session_id: "s36", check_in_time: "2026-12-02T12:01:00Z" }] } };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("button", { name: "Check-out" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
  });

  it("đã check-out: 'Đã điểm danh', không còn nút", () => {
    vi.setSystemTime(new Date("2026-12-02T14:30:00Z")); // 21:30 VN
    attendances = {
      data: { attendances: [{ session_id: "s36", check_in_time: "2026-12-02T12:01:00Z", check_out_time: "2026-12-02T14:00:00Z" }] },
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText("Đã điểm danh")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("buổi live đang diễn ra: 'Vào lớp live' trỏ tới phòng; bài hạn hôm nay: 'Làm bài' với 'Hạn 22:04'", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l1", title: "Ôn tập", status: "live", class_id: "c1", scheduled_at: "2026-12-02T07:30:00Z", scheduled_end_at: "2026-12-02T09:00:00Z", created_at: "" }],
      },
    };
    assignments = { data: [assignment()] };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("link", { name: "Vào lớp live" }).getAttribute("href")).toBe("/rooms/l1");
    expect(screen.getByText("Hạn 22:04")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Làm bài" }).getAttribute("href")).toBe("/my-assignments");
    expect(screen.getByRole("link", { name: "Làm bài" }).className).toContain("min-h-[44px]");
    expect(screen.getByText("2 mục")).toBeTruthy();
  });

  it("buổi live còn 'scheduled' dù đã tới giờ: không có 'Vào lớp live'", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    live = {
      data: {
        sessions: [{ id: "l2", title: "Chưa mở", status: "scheduled", class_id: "c1", scheduled_at: "2026-12-02T07:30:00Z", scheduled_end_at: "2026-12-02T09:00:00Z", created_at: "" }],
      },
    };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText(/Chưa mở/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Vào lớp live" })).toBeNull();
  });

  it("bài có end_time hỏng: bỏ qua dòng đó, không sập", () => {
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
    timetable = { data: { entries: [], cancelled: [] } };
    assignments = { data: [assignment({ id: "bad", title: "Hạn hỏng", end_time: "not-a-date" }), assignment()] };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByText(/Hạn hỏng/)).toBeNull();
    expect(screen.getByText("Bài tập: Bài 1")).toBeTruthy();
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
});
