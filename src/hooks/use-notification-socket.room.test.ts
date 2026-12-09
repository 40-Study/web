/**
 * Thông báo "Phòng học đã mở" (reference_type livestream) không bật toast khi người dùng đang ở đúng phòng đó,
 * ví dụ giáo viên vừa bấm "Dạy ngay"; ở trang khác hoặc phòng khác vẫn báo như cũ.
 */
import { afterEach, describe, expect, it } from "vitest";
import { isInsideNotifiedRoom } from "./use-notification-socket";

const roomOpened = (id: string) => ({ reference_type: "livestream", reference_id: id });

describe("isInsideNotifiedRoom", () => {
  afterEach(() => window.history.pushState({}, "", "/"));

  it("đang ở đúng phòng của thông báo: không cần toast", () => {
    window.history.pushState({}, "", "/rooms/live-1");
    expect(isInsideNotifiedRoom(roomOpened("live-1"))).toBe(true);
  });

  it("ở phòng khác hoặc trang khác: vẫn báo", () => {
    window.history.pushState({}, "", "/rooms/live-2");
    expect(isInsideNotifiedRoom(roomOpened("live-1"))).toBe(false);
    window.history.pushState({}, "", "/teacher/schedule");
    expect(isInsideNotifiedRoom(roomOpened("live-1"))).toBe(false);
  });

  it("thông báo không phải buổi live: không bị ảnh hưởng", () => {
    window.history.pushState({}, "", "/rooms/live-1");
    expect(isInsideNotifiedRoom({ reference_type: "course", reference_id: "live-1" })).toBe(false);
    expect(isInsideNotifiedRoom({ reference_type: "livestream" })).toBe(false);
  });
});
