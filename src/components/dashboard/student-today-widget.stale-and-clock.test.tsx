/**
 * Khối "Hôm nay": (1) chỉ báo lỗi cho nguồn trang chứa giao (`reportSources`), để mỗi query lỗi chỉ có MỘT nút
 * "Thử lại" trên trang; (2) "bây giờ" tính lại mỗi phút và khi tab hiện lại (cửa sổ check-in mở trên tab để lâu,
 * buổi hôm qua biến mất sau nửa đêm).
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { query, session, type Src } from "./student-today-widget.test-fixtures";

let timetable: Src;
let live: Src;
let assignments: Src;

vi.mock("@/hooks/queries/use-class-schedule", () => ({ useMyTimetableEntries: () => query(timetable) }));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => query(live) }));
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({ useMyAssignmentList: () => query(assignments) }));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useMyAttendances: () => query({ data: { attendances: [] } }),
  useCheckIn: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckOut: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { StudentTodayWidget, todaySummary } from "./student-today-widget";

beforeEach(() => {
  timetable = { data: { entries: [session()], cancelled: [] } };
  live = { data: { sessions: [] } };
  assignments = { data: [] };
});
afterEach(() => vi.useRealTimers());

describe("StudentTodayWidget: thông báo lỗi theo nguồn được giao", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
  });

  it("mặc định không tự báo nguồn nào (trang chứa báo)", () => {
    timetable = { ...timetable, isError: true };
    live = { ...live, isError: true };
    assignments = { ...assignments, isError: true };
    render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    expect(screen.getByText(/Lớp ReactJS K12/)).toBeTruthy();
  });

  it("chỉ nguồn được giao: live lỗi còn cache -> một 'Thử lại' chỉ làm mới live", () => {
    const refetchLive = vi.fn(async () => undefined);
    const refetchTimetable = vi.fn(async () => undefined);
    timetable = { ...timetable, isError: true, refetch: refetchTimetable };
    live = { ...live, isError: true, refetch: refetchLive };
    render(<StudentTodayWidget showEmpty reportSources={["live"]} />);
    const buttons = screen.getAllByRole("button", { name: "Thử lại" });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(refetchLive).toHaveBeenCalledTimes(1);
    expect(refetchTimetable).not.toHaveBeenCalled();
  });

  it("thời khoá biểu lỗi lần đầu: không kết luận 'trống'; 'Thử lại' chỉ khi khối báo nguồn đó", () => {
    timetable = { data: undefined, isError: true };
    const { unmount } = render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByText(/không có buổi học/)).toBeNull();
    expect(screen.getByText("Chưa tải được lịch hôm nay.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
    unmount();
    render(<StudentTodayWidget reportSources={["timetable"]} />);
    expect(screen.getByRole("button", { name: "Thử lại" }).className).toContain("min-h-[44px]");
  });
});

describe("StudentTodayWidget: đồng hồ", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] }));

  it("tab mở từ 18:20: sau 10 phút nút Check-in tự hiện", () => {
    vi.setSystemTime(new Date("2026-12-02T11:20:00Z")); // 18:20 VN
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByText("Mở check-in lúc 18:30")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(10 * 60_000);
    });
    expect(screen.getByRole("button", { name: "Check-in" })).toBeTruthy();
  });

  it("tab hiện lại sau nửa đêm: buổi hôm qua biến khỏi 'Hôm nay'", () => {
    vi.setSystemTime(new Date("2026-12-02T13:00:00Z")); // 20:00 VN, trong buổi
    render(<StudentTodayWidget showEmpty />);
    expect(screen.getByRole("button", { name: "Check-in" })).toBeTruthy();
    vi.setSystemTime(new Date("2026-12-02T17:30:00Z")); // 00:30 VN ngày 03/12, interval chưa chạy
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
    expect(screen.getByText("Hôm nay bạn không có buổi học hay bài đến hạn.")).toBeTruthy();
  });
});

describe("StudentTodayWidget: thu gọn trên mobile (trang Lịch học)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T08:00:00Z"));
  });

  it("một dòng tóm tắt bấm để mở; nội dung ẩn dưới sm cho tới khi mở, từ sm luôn hiện", () => {
    render(<StudentTodayWidget collapsibleOnMobile />);
    const toggle = screen.getByRole("button", { name: /Hôm nay\s*1 buổi/ });
    expect(toggle.className).toContain("sm:hidden");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(toggle.getAttribute("aria-controls") as string) as HTMLElement;
    expect(panel.className).toBe("hidden sm:block");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.className).toBe("");
  });

  it("mặc định (trang chủ) không có dòng tóm tắt", () => {
    render(<StudentTodayWidget showEmpty />);
    expect(screen.queryByRole("button", { name: /Hôm nay/ })).toBeNull();
  });

  it("todaySummary đếm buổi (kể cả live) và bài", () => {
    expect(todaySummary([{ kind: "class" }, { kind: "live" }, { kind: "assignment" }])).toBe("2 buổi · 1 bài đến hạn");
    expect(todaySummary([{ kind: "assignment" }])).toBe("1 bài đến hạn");
  });
});
