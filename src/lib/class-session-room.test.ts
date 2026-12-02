import { describe, expect, it } from "vitest";
import { canJoinClassRoom, classRoomIds, roomHref, roomOf } from "./class-session-room";

// Buổi học 19:00-21:00 ngày 02/12/2026; mọi mốc là giờ tường VN.
const start = new Date(2026, 11, 2, 19, 0);
const end = new Date(2026, 11, 2, 21, 0);
const at = (h: number, m: number) => new Date(2026, 11, 2, h, m);
const room = { sessionId: "room-1", status: "scheduled" };

describe("roomOf", () => {
  it("chỉ có phòng khi backend trả id; trống/thiếu thì không", () => {
    expect(roomOf({ livestream_session_id: "r1", livestream_status: "live" })).toEqual({ sessionId: "r1", status: "live" });
    expect(roomOf({ livestream_session_id: "r1" })).toEqual({ sessionId: "r1", status: undefined });
    expect(roomOf({ livestream_session_id: null })).toBeUndefined();
    expect(roomOf({ livestream_session_id: "  " })).toBeUndefined();
    expect(roomOf({})).toBeUndefined();
  });
});

describe("canJoinClassRoom", () => {
  it("từ đúng T-15 tới hết giờ kết thúc + 15 phút (gồm cả hai mốc)", () => {
    expect(canJoinClassRoom(room, start, end, at(18, 44))).toBe(false);
    expect(canJoinClassRoom(room, start, end, at(18, 45))).toBe(true);
    expect(canJoinClassRoom(room, start, end, at(20, 0))).toBe(true);
    expect(canJoinClassRoom(room, start, end, at(21, 15))).toBe(true);
    expect(canJoinClassRoom(room, start, end, at(21, 16))).toBe(false);
  });

  it("không có phòng, hoặc phòng đã kết thúc/huỷ: không hiện nút dù đang trong khung giờ", () => {
    expect(canJoinClassRoom(undefined, start, end, at(19, 30))).toBe(false);
    expect(canJoinClassRoom({ ...room, status: "ended" }, start, end, at(19, 30))).toBe(false);
    expect(canJoinClassRoom({ ...room, status: "cancelled" }, start, end, at(19, 30))).toBe(false);
    expect(canJoinClassRoom({ ...room, status: "live" }, start, end, at(19, 30))).toBe(true);
    expect(canJoinClassRoom({ sessionId: "r" }, start, end, at(19, 30))).toBe(true);
  });
});

describe("roomHref / classRoomIds", () => {
  it("đường dẫn phòng mã hoá id; tập id phòng đã gắn bỏ mục không có phòng", () => {
    expect(roomHref({ sessionId: "a/b" })).toBe("/rooms/a%2Fb");
    expect([...classRoomIds([{ livestream_session_id: "r1" }, {}, { livestream_session_id: null }, { livestream_session_id: "r2" }])]).toEqual(["r1", "r2"]);
  });
});
