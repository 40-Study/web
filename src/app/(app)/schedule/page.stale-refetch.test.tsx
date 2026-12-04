/**
 * Q10 #148 H1/M3: /schedule còn lịch cache mà refetch nền lỗi: giữ lịch + MỘT thông báo 'Thử lại' cho cả hai nguồn
 * (thời khoá biểu + buổi live), trước đây im lặng. Nguồn lỗi lần đầu vẫn là dòng 'Chưa tải được đầy đủ lịch học'.
 * Khối "Hôm nay" thật được render: nó dùng chung query buổi live với trang nên không được báo thêm; thời khoá biểu của
 * khối (hôm nay..+7) là query khác nên khối tự báo.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refetchTimetable = vi.fn(async () => undefined);
const refetchLive = vi.fn(async () => undefined);
const refetchTodayTimetable = vi.fn(async () => undefined);
type Q = { data: unknown; isError: boolean };
let timetable: Q;
let live: Q;
let todayTimetable: Q;
let assignments: Q;
let personal: Q;
const refetchPersonal = vi.fn(async () => undefined);
const grid = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock("@/hooks/queries/use-class-schedule", () => ({
  // Trang: tuần đang xem (khoảng do lưới báo, lưới bị mock nên chưa có). Khối "Hôm nay": khoảng hôm nay..+7.
  useMyTimetableEntries: (range?: unknown) =>
    range ? { ...todayTimetable, isPending: false, refetch: refetchTodayTimetable } : { ...timetable, isLoading: false, refetch: refetchTimetable },
}));
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({ useMyAssignmentList: () => ({ ...assignments, isPending: false, refetch: vi.fn() }) }));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useMyAttendances: () => ({ data: { attendances: [] }, isError: false, refetch: vi.fn() }),
  useCheckIn: () => ({ mutate: vi.fn(), isPending: false }),
  useCheckOut: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-personal-schedule-events", () => ({
  usePersonalScheduleEvents: () => ({ events: [], find: () => undefined, ...personal, refetch: refetchPersonal }),
}));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: () => ({ ...live, refetch: refetchLive }) }));
vi.mock("@/components/schedule/week-calendar-grid", () => ({
  default: (props: Record<string, unknown>) => {
    grid.props = props;
    return <div data-testid="grid">{props.headerActions as React.ReactNode}</div>;
  },
}));
vi.mock("@/components/schedule/schedule-event-detail-dialog", () => ({ default: () => null }));

import SchedulePage from "./page";

const TIMETABLE = { entries: [], cancelled: [] };

beforeEach(() => {
  refetchTimetable.mockClear();
  refetchLive.mockClear();
  timetable = { data: TIMETABLE, isError: false };
  live = { data: { sessions: [] }, isError: false };
  todayTimetable = { data: TIMETABLE, isError: false };
  assignments = { data: [], isError: false };
  personal = { data: [], isError: false };
  refetchPersonal.mockClear();
});

describe("/schedule — Q10 #148", () => {
  it("không lỗi: không có thông báo", () => {
    render(<SchedulePage />);
    expect(screen.queryByText(/Không làm mới được/)).toBeNull();
  });

  it("H1: thời khoá biểu refetch lỗi mà còn cache: giữ lịch + thông báo, 'Thử lại' chỉ làm mới nguồn lỗi", () => {
    timetable = { data: TIMETABLE, isError: true };
    render(<SchedulePage />);
    expect(screen.getByTestId("grid")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Không làm mới được lịch học");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetchTimetable).toHaveBeenCalledTimes(1);
    expect(refetchLive).not.toHaveBeenCalled();
  });

  it("M3: cả hai nguồn cùng lỗi mà còn cache: MỘT thông báo, làm mới cả hai", () => {
    timetable = { data: TIMETABLE, isError: true };
    live = { data: { sessions: [] }, isError: true };
    render(<SchedulePage />);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetchTimetable).toHaveBeenCalledTimes(1);
    expect(refetchLive).toHaveBeenCalledTimes(1);
  });

  it("buổi live (chung với khối Hôm nay) lỗi mà còn cache: đúng MỘT 'Thử lại'", () => {
    live = { data: { sessions: [] }, isError: true };
    render(<SchedulePage />);
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
  });

  it("thời khoá biểu hôm nay..+7 (chỉ khối Hôm nay tải) lỗi mà còn cache: khối tự báo, 'Thử lại' làm mới đúng query đó", () => {
    todayTimetable = { data: TIMETABLE, isError: true };
    render(<SchedulePage />);
    const buttons = screen.getAllByRole("button", { name: "Thử lại" });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(refetchTodayTimetable).toHaveBeenCalledTimes(1);
    expect(refetchTimetable).not.toHaveBeenCalled();
  });

  it("lưới: truyền loading, mobile dạng danh sách, gộp '+N', tiêu đề h2, 'Ghi chú' là nút phụ", () => {
    render(<SchedulePage />);
    expect(grid.props).toMatchObject({ loading: false, agendaView: true, eventMaxStack: 2, headingLevel: "h2", heading: "Thời khoá biểu" });
    expect(screen.getByRole("button", { name: "Ghi chú" }).className).toContain("border-border");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("nguồn lỗi LẦN ĐẦU (chưa có data): giữ dòng lỗi cũ, không giả làm dữ liệu cũ", () => {
    timetable = { data: undefined, isError: true };
    render(<SchedulePage />);
    expect(screen.getByRole("alert").textContent).toContain("Chưa tải được đầy đủ lịch học");
    expect(screen.queryByText(/Không làm mới được/)).toBeNull();
  });

  it("việc riêng (me/events) lỗi lần đầu: báo cùng dòng lỗi lịch, 'Thử lại' tải lại đúng nguồn đó", () => {
    personal = { data: undefined, isError: true };
    render(<SchedulePage />);
    expect(screen.getByRole("alert").textContent).toContain("Chưa tải được đầy đủ lịch học");
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    expect(refetchPersonal).toHaveBeenCalledTimes(1);
    expect(refetchTimetable).not.toHaveBeenCalled();
  });
});
