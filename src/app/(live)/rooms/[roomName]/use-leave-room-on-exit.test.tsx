import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const leaveKeepalive = vi.fn();
vi.mock("@/services/live-session.service", () => ({ liveSessionService: { leaveKeepalive: (id: string) => leaveKeepalive(id) } }));

import { LEAVE_AFTER_UNMOUNT_MS, useLeaveRoomOnExit } from "./use-leave-room-on-exit";

beforeEach(() => {
  vi.useFakeTimers();
  leaveKeepalive.mockClear();
});
afterEach(() => vi.useRealTimers());

function pageHide(persisted: boolean) {
  const e = new Event("pagehide") as PageTransitionEvent;
  Object.defineProperty(e, "persisted", { value: persisted });
  window.dispatchEvent(e);
}

describe("useLeaveRoomOnExit", () => {
  it("đóng tab / chuyển đi nơi khác: báo rời ngay", () => {
    renderHook(() => useLeaveRoomOnExit("s1"));
    pageHide(false);
    expect(leaveKeepalive).toHaveBeenCalledWith("s1");
  });

  it("trang vào bfcache (persisted) chưa phải rời thật", () => {
    renderHook(() => useLeaveRoomOnExit("s1"));
    pageHide(true);
    expect(leaveKeepalive).not.toHaveBeenCalled();
  });

  it("chuyển trang trong app (gỡ component): báo rời sau một nhịp chờ", () => {
    const { unmount } = renderHook(() => useLeaveRoomOnExit("s2"));
    unmount();
    expect(leaveKeepalive).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LEAVE_AFTER_UNMOUNT_MS);
    expect(leaveKeepalive).toHaveBeenCalledTimes(1);
    expect(leaveKeepalive).toHaveBeenCalledWith("s2");
  });

  it("gỡ rồi dựng lại ngay (React dev): không báo rời", () => {
    const first = renderHook(() => useLeaveRoomOnExit("s3"));
    first.unmount();
    renderHook(() => useLeaveRoomOnExit("s3"));
    vi.advanceTimersByTime(LEAVE_AFTER_UNMOUNT_MS * 2);
    expect(leaveKeepalive).not.toHaveBeenCalled();
  });

  it("buổi đã kết thúc: không gọi rời (server đã chốt, sẽ trả 404)", () => {
    const ended = { current: true };
    const { unmount } = renderHook(() => useLeaveRoomOnExit("s4", ended));
    pageHide(false);
    unmount();
    vi.advanceTimersByTime(LEAVE_AFTER_UNMOUNT_MS);
    expect(leaveKeepalive).not.toHaveBeenCalled();
  });

  it("cờ kết thúc bật sau khi dựng hook vẫn được tôn trọng khi gỡ component", () => {
    const ended = { current: false };
    const { unmount } = renderHook(() => useLeaveRoomOnExit("s5", ended));
    ended.current = true;
    unmount();
    vi.advanceTimersByTime(LEAVE_AFTER_UNMOUNT_MS);
    expect(leaveKeepalive).not.toHaveBeenCalled();
  });
});
