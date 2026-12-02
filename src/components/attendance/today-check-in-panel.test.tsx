/**
 * G26: học viên tự check-in/check-out buổi học HÔM NAY (giờ VN) ở trang Chuyên cần.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

const timetable = vi.fn();
const checkIn = vi.fn();
const checkOut = vi.fn();
vi.mock("@/hooks/queries/use-class-schedule", () => ({
  useMyTimetableEntries: (...args: unknown[]) => timetable(...args),
}));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useCheckIn: (id: string) => ({ mutate: () => checkIn(id), isPending: false }),
  useCheckOut: (id: string) => ({ mutate: () => checkOut(id), isPending: false }),
}));

import { describeCheckInError } from "./check-in-errors";
import { TodayCheckInPanel, todaySessions, vnTodayYmd } from "./today-check-in-panel";

const entry = (over: Record<string, unknown>) => ({
  class_id: "c1",
  class_name: "Python K12",
  day_of_week: 0,
  start_time: "19:00",
  end_time: "21:00",
  status: "scheduled",
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // 17:30 UTC ngày 28 = 00:30 ngày 29 giờ VN: "hôm nay" phải là 29/11 dù máy CI chạy UTC.
  vi.setSystemTime(new Date("2026-11-28T17:30:00Z"));
  timetable.mockReset();
  checkIn.mockReset();
  checkOut.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("vnTodayYmd / todaySessions", () => {
  it("ngày theo giờ Việt Nam, không theo múi giờ máy", () => {
    expect(vnTodayYmd(new Date("2026-11-28T17:30:00Z"))).toBe("2026-11-29");
    expect(vnTodayYmd(new Date("2026-11-28T16:59:59Z"))).toBe("2026-11-28");
  });

  it("chỉ lấy buổi cụ thể (có session_id) của hôm nay, xếp theo giờ bắt đầu", () => {
    const list = todaySessions(
      [
        entry({ session_id: "late", date: "2026-11-29", start_time: "19:00" }),
        entry({ session_id: "early", date: "2026-11-29T00:00:00+07:00", start_time: "08:00" }),
        entry({ session_id: "yesterday", date: "2026-11-28" }),
        entry({ schedule_id: "weekly" }),
      ] as never,
      "2026-11-29"
    );
    expect(list.map((s) => s.session_id)).toEqual(["early", "late"]);
  });
});

describe("TodayCheckInPanel", () => {
  it("gọi lịch đúng một ngày hôm nay; trước cửa sổ: 'Mở check-in lúc 18:30' như khối Hôm nay, chưa có nút", () => {
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-29" })] }, isLoading: false, isError: false });
    render(<TodayCheckInPanel attendances={[]} />);
    expect(timetable).toHaveBeenLastCalledWith({ from: "2026-11-29", to: "2026-11-29" });
    expect(screen.getByText("Mở check-in lúc 18:30")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check-in" })).toBeNull();
  });

  it("trong cửa sổ (18:45): nút Check-in", () => {
    vi.setSystemTime(new Date("2026-11-29T11:45:00Z")); // 18:45 VN
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-29" })] }, isLoading: false, isError: false });
    render(<TodayCheckInPanel attendances={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Check-in" }));
    expect(checkIn).toHaveBeenCalledWith("s1");
  });

  it("qua giờ kết thúc mà chưa check-in, vẫn trong ngày: nút 'Check-in (muộn)' (backend vẫn nhận)", () => {
    vi.setSystemTime(new Date("2026-11-29T14:30:00Z")); // 21:30 VN
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-29" })] }, isLoading: false, isError: false });
    render(<TodayCheckInPanel attendances={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Check-in (muộn)" }));
    expect(checkIn).toHaveBeenCalledWith("s1");
  });

  it("buổi giảng viên đã đóng (completed): 'Đã hết giờ check-in', không có nút", () => {
    vi.setSystemTime(new Date("2026-11-29T14:30:00Z"));
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-29", status: "completed" })] }, isLoading: false, isError: false });
    render(<TodayCheckInPanel attendances={[]} />);
    expect(screen.getByText("Đã hết giờ check-in")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("đã check-in -> Check-out; hiện phút muộn", () => {
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-29" })] }, isLoading: false, isError: false });
    render(
      <TodayCheckInPanel
        attendances={[{ id: "a", session_id: "s1", student_id: "u", status: "late", late_minutes: 7, check_in_time: "2026-11-29T12:07:00Z" }]}
      />
    );
    expect(screen.getByText(/Muộn 7 phút/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check-out" }));
    expect(checkOut).toHaveBeenCalledWith("s1");
  });

  it("đã check-out -> báo xong, hiện phút về sớm, không còn nút", () => {
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-29" })] }, isLoading: false, isError: false });
    const att = {
      id: "a",
      session_id: "s1",
      student_id: "u",
      status: "present" as const,
      check_in_time: "2026-11-29T12:00:00Z",
      check_out_time: "2026-11-29T13:40:00Z",
      early_leave_minutes: 20,
    };
    render(<TodayCheckInPanel attendances={[att]} />);
    expect(screen.getByText("Đã điểm danh")).toBeTruthy();
    expect(screen.getByText(/Về sớm 20 phút/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("hôm nay không có buổi -> không hiện gì", () => {
    timetable.mockReturnValue({ data: { entries: [entry({ session_id: "s1", date: "2026-11-30" })] }, isLoading: false, isError: false });
    const { container } = render(<TodayCheckInPanel attendances={[]} />);
    expect(container.textContent).toBe("");
  });
});

describe("describeCheckInError", () => {
  it("409 ngoài ngày / buổi đóng, 422 chưa bắt đầu, 400 chưa check-in: câu tiếng Việt", () => {
    expect(describeCheckInError(new ApiError(409, "UNKNOWN", "check-in is only open on the day of the session"), "check-in")).toContain(
      "trong ngày của buổi học"
    );
    expect(describeCheckInError(new ApiError(422, "ERR_SESSION_NOT_STARTED", "x"), "check-in")).toBe("Buổi học chưa bắt đầu.");
    expect(describeCheckInError(new ApiError(400, "UNKNOWN", "no check-in found for this session"), "check-out")).toBe(
      "Bạn cần check-in trước khi check-out."
    );
  });
});
