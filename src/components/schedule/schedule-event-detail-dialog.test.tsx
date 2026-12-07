/**
 * Q5-PG-08: hộp thoại chi tiết buổi học (phụ huynh xem lịch của con) ghi "SẮP DIỄN RA" cho buổi đã kết thúc hôm
 * qua và gắn chip "Video" cho mọi buổi học của lớp.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ScheduleEventDetailDialog, { TEACHER_ROOM_NOT_OPEN } from "./schedule-event-detail-dialog";
import type { ScheduleEvent } from "./week-calendar-grid";

const event = (over: Partial<ScheduleEvent> = {}): ScheduleEvent => ({
  id: "e1",
  title: "ReactJS: Hooks",
  startTime: "2026-11-23T19:00:00.000Z",
  endTime: "2026-11-23T21:00:00.000Z",
  type: "video",
  status: "upcoming",
  kind: "class-session",
  ...over,
});

const show = (e: ScheduleEvent) => render(<ScheduleEventDetailDialog event={e} open onOpenChange={() => {}} />);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-24T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("ScheduleEventDetailDialog", () => {
  it("buổi đã kết thúc mà server vẫn để upcoming: ghi ĐÃ DIỄN RA", () => {
    show(event());
    expect(screen.getByText("ĐÃ DIỄN RA")).toBeTruthy();
    expect(screen.queryByText("SẮP DIỄN RA")).toBeNull();
  });

  it("C3: buổi live đã kết thúc có recordingsUrl -> nút 'Xem bản ghi'; không có thì không hiện", () => {
    show(event({ type: "livestream", kind: "livestream", status: "completed", recordingsUrl: "/rooms/s1/recordings" }));
    expect(screen.getByRole("link", { name: "Xem bản ghi" }).getAttribute("href")).toBe("/rooms/s1/recordings");
  });

  it("C3: không có recordingsUrl -> không có nút xem bản ghi", () => {
    show(event({ type: "livestream", kind: "livestream", status: "completed" }));
    expect(screen.queryByRole("link", { name: "Xem bản ghi" })).toBeNull();
  });

  it("buổi chưa kết thúc: vẫn SẮP DIỄN RA", () => {
    show(event({ startTime: "2026-11-25T19:00:00.000Z", endTime: "2026-11-25T21:00:00.000Z" }));
    expect(screen.getByText("SẮP DIỄN RA")).toBeTruthy();
  });

  it("lịch lặp tuần (ngày giả 2000-01-01) không bị coi là đã qua", () => {
    show(event({ startTime: "2000-01-01T19:00:00.000Z", endTime: "2000-01-01T21:00:00.000Z", weekly: { daysOfWeek: [1], startTime: "19:00", endTime: "21:00" } }));
    expect(screen.getByText("SẮP DIỄN RA")).toBeTruthy();
  });

  it("trạng thái completed giữ nguyên nhãn ĐÃ HOÀN THÀNH", () => {
    show(event({ status: "completed" }));
    expect(screen.getByText("ĐÃ HOÀN THÀNH")).toBeTruthy();
  });

  it("buổi học của lớp không có chip Video; livestream vẫn có chip loại", () => {
    const { unmount } = show(event());
    expect(screen.queryByText("Video")).toBeNull();
    unmount();
    show(event({ kind: "livestream", type: "livestream" }));
    expect(screen.getByText("Livestream")).toBeTruthy();
  });

  // Round 2 (L3): huỷ buổi ngay từ popup lịch giảng viên, chỉ khi buổi CHƯA bắt đầu.
  describe("nút Huỷ buổi", () => {
    // "now" = 2026-11-24T10:00Z = 17:00 giờ VN.
    const target = (over = {}) => ({ classId: "c1", sessionId: "s1", date: "2026-11-25", startTime: "19:00", ...over });
    const upcoming = (over: Partial<ScheduleEvent> = {}) =>
      event({ startTime: "2026-11-25T19:00:00.000Z", endTime: "2026-11-25T21:00:00.000Z", cancelTarget: target(), ...over });
    const showWith = (e: ScheduleEvent, onCancelSession?: (e: ScheduleEvent) => void) =>
      render(<ScheduleEventDetailDialog event={e} open onOpenChange={() => {}} onCancelSession={onCancelSession} />);

    it("buổi chưa bắt đầu + có handler: hiện nút và gọi handler với đúng buổi", () => {
      const onCancel = vi.fn();
      const e = upcoming();
      showWith(e, onCancel);
      fireEvent.click(screen.getByRole("button", { name: /Huỷ buổi/ }));
      expect(onCancel).toHaveBeenCalledWith(e);
    });

    it("không truyền handler (trang phụ huynh/học viên): không có nút", () => {
      showWith(upcoming());
      expect(screen.queryByRole("button", { name: /Huỷ buổi/ })).toBeNull();
    });

    it("buổi đã bắt đầu theo giờ VN (16:00 hôm nay, bây giờ là 17:00): không có nút", () => {
      showWith(upcoming({ cancelTarget: target({ date: "2026-11-24", startTime: "16:00" }) }), vi.fn());
      expect(screen.queryByRole("button", { name: /Huỷ buổi/ })).toBeNull();
    });

    it("không có cancelTarget (livestream, lịch lặp, buổi đã xong): không có nút", () => {
      showWith(upcoming({ cancelTarget: undefined }), vi.fn());
      expect(screen.queryByRole("button", { name: /Huỷ buổi/ })).toBeNull();
    });
  });
  describe("nút Xin nghỉ buổi này", () => {
    const target = (over = {}) => ({ classId: "c1", sessionId: "s1", date: "2026-11-25", startTime: "19:00", ...over });
    const upcoming = (over: Partial<ScheduleEvent> = {}) =>
      event({ startTime: "2026-11-25T19:00:00.000Z", endTime: "2026-11-25T21:00:00.000Z", cancelTarget: target(), ...over });
    const showWith = (e: ScheduleEvent, onRequestLeave?: (e: ScheduleEvent) => void) =>
      render(<ScheduleEventDetailDialog event={e} open onOpenChange={() => {}} onRequestLeave={onRequestLeave} />);

    it("buổi chưa bắt đầu + có handler: hiện nút và gọi handler với đúng buổi", () => {
      const onRequestLeave = vi.fn();
      const e = upcoming();
      showWith(e, onRequestLeave);
      fireEvent.click(screen.getByRole("button", { name: /Xin nghỉ buổi này/ }));
      expect(onRequestLeave).toHaveBeenCalledWith(e);
    });

    it("không truyền handler (phụ huynh/học viên), buổi đã bắt đầu hoặc không có cancelTarget: không có nút", () => {
      const { unmount } = showWith(upcoming());
      expect(screen.queryByRole("button", { name: /Xin nghỉ buổi này/ })).toBeNull();
      unmount();
      const started = showWith(upcoming({ cancelTarget: target({ date: "2026-11-24", startTime: "16:00" }) }), vi.fn());
      expect(screen.queryByRole("button", { name: /Xin nghỉ buổi này/ })).toBeNull();
      started.unmount();
      showWith(upcoming({ cancelTarget: undefined }), vi.fn());
      expect(screen.queryByRole("button", { name: /Xin nghỉ buổi này/ })).toBeNull();
    });
  });
  it("buổi live đã kết thúc ở lịch giảng viên: có Xem bản ghi và Xoá buổi live; buổi của lớp thì không có nút xoá", () => {
    const onDelete = vi.fn();
    const live = event({ kind: "livestream", type: "livestream", status: "completed", recordingsUrl: "/rooms/s1/recordings" });
    const { unmount } = render(<ScheduleEventDetailDialog event={live} open onOpenChange={() => {}} onDeleteLiveSession={onDelete} />);
    expect(screen.getByRole("link", { name: "Xem bản ghi" }).getAttribute("href")).toBe("/rooms/s1/recordings");
    fireEvent.click(screen.getByRole("button", { name: /Xoá buổi live/ }));
    expect(onDelete).toHaveBeenCalledWith(live);
    unmount();
    render(<ScheduleEventDetailDialog event={event()} open onOpenChange={() => {}} onDeleteLiveSession={onDelete} />);
    expect(screen.queryByRole("button", { name: /Xoá buổi live/ })).toBeNull();
  });
});

describe("Vào phòng (phòng live gắn với buổi lớp)", () => {
  // Buổi 19:00-21:00 giờ VN ngày 02/12/2026; startTime/endTime là ISO của Date có trường local = giờ tường VN.
  const room = (over: Partial<ScheduleEvent> = {}) =>
    event({
      startTime: new Date(2026, 11, 2, 19, 0).toISOString(),
      endTime: new Date(2026, 11, 2, 21, 0).toISOString(),
      room: { sessionId: "room-1", status: "scheduled" },
      ...over,
    });

  it("trong khung T-15 .. kết thúc + 15: có link tới phòng; trước T-15 và sau khung thì không", () => {
    vi.setSystemTime(new Date("2026-12-02T11:50:00Z")); // 18:50 VN
    const first = show(room());
    expect(screen.getByRole("link", { name: "Vào phòng" }).getAttribute("href")).toBe("/rooms/room-1");
    first.unmount();

    vi.setSystemTime(new Date("2026-12-02T11:40:00Z")); // 18:40 VN
    const early = show(room());
    expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
    early.unmount();

    vi.setSystemTime(new Date("2026-12-02T14:20:00Z")); // 21:20 VN
    show(room());
    expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
  });

  it("buổi không có phòng: không có nút dù đang trong giờ học", () => {
    vi.setSystemTime(new Date("2026-12-02T12:30:00Z")); // 19:30 VN
    show(room({ room: undefined }));
    expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
  });

  it("trạng thái kèm lối vào: trước T-15 'Phòng mở lúc 18:45'; phòng scheduled trong khung 'Chờ giáo viên bắt đầu'; live thì chỉ nút", () => {
    vi.setSystemTime(new Date("2026-12-02T11:00:00Z")); // 18:00 VN
    const early = show(room());
    expect(screen.getByText("Phòng mở lúc 18:45")).toBeTruthy();
    early.unmount();

    vi.setSystemTime(new Date("2026-12-02T11:50:00Z")); // 18:50 VN
    const waiting = show(room());
    expect(screen.getByText("Chờ giáo viên bắt đầu")).toBeTruthy();
    waiting.unmount();

    show(room({ room: { sessionId: "room-1", status: "live" } }));
    expect(screen.getByRole("link", { name: "Vào phòng" })).toBeTruthy();
    expect(screen.queryByText(/Chờ giáo viên|Phòng mở lúc/)).toBeNull();
  });

  it("giảng viên xem: phòng chưa chạy trong khung là chưa mở được, không ghi 'Chờ giáo viên bắt đầu'", () => {
    vi.setSystemTime(new Date("2026-12-02T11:50:00Z")); // 18:50 VN
    render(<ScheduleEventDetailDialog event={room()} open onOpenChange={() => {}} viewer="teacher" />);
    expect(screen.getByText(TEACHER_ROOM_NOT_OPEN)).toBeTruthy();
    expect(screen.queryByText("Chờ giáo viên bắt đầu")).toBeNull();
  });

  it("ghi chú của buổi (địa điểm buổi bù) hiện trong hộp chi tiết", () => {
    vi.setSystemTime(new Date("2026-12-02T11:00:00Z"));
    show(room({ description: "Địa điểm: Phòng A101" }));
    expect(screen.getByText("Địa điểm: Phòng A101")).toBeTruthy();
  });

  it("buổi lớp chưa được gắn phòng (trước T-15): vẫn báo giờ mở phòng", () => {
    vi.setSystemTime(new Date("2026-12-02T11:00:00Z")); // 18:00 VN
    show(room({ room: undefined }));
    expect(screen.getByText("Phòng mở lúc 18:45")).toBeTruthy();
  });

  it("buổi live lẻ (lịch học viên): cùng quy tắc với buổi lớp; đã kết thúc hay đã huỷ thì không có lối vào", () => {
    const live = (status: string) =>
      room({ kind: "livestream", type: "livestream", room: { sessionId: "live-9", status } });
    vi.setSystemTime(new Date("2026-12-02T11:50:00Z")); // 18:50 VN, T-10
    const scheduled = show(live("scheduled"));
    expect(screen.getByRole("link", { name: "Vào phòng" }).getAttribute("href")).toBe("/rooms/live-9");
    scheduled.unmount();
    for (const status of ["ended", "cancelled"]) {
      const view = show(live(status));
      expect(screen.queryByRole("link", { name: "Vào phòng" })).toBeNull();
      view.unmount();
    }
  });
});

