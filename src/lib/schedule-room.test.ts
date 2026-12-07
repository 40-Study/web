import { describe, expect, it } from "vitest";
import { roomIdForName, scheduleRoomToSend } from "./schedule-room";

const rooms = [
  { id: "r1", name: "P.101" },
  { id: "r2", name: "P.102" },
];

describe("roomIdForName", () => {
  it("khớp tên không phân biệt hoa thường và khoảng trắng", () => {
    expect(roomIdForName(rooms, " p.102 ")).toBe("r2");
  });
  it("trả rỗng khi không có tên, tên lạ hoặc chưa tải danh sách", () => {
    expect(roomIdForName(rooms, null)).toBe("");
    expect(roomIdForName(rooms, "Phòng 301")).toBe("");
    expect(roomIdForName(undefined, "P.101")).toBe("");
  });
});

describe("scheduleRoomToSend", () => {
  const base = { rooms, original: "Phòng 301", editing: true };
  it("chưa chọn lại thì giữ chuỗi cũ", () => {
    expect(scheduleRoomToSend({ ...base, touched: false, roomId: "" })).toBe("Phòng 301");
    expect(scheduleRoomToSend({ ...base, touched: false, roomId: "", original: null })).toBeUndefined();
  });
  it("chọn phòng thì gửi tên phòng", () => {
    expect(scheduleRoomToSend({ ...base, touched: true, roomId: "r1" })).toBe("P.101");
  });
  it("bỏ chọn: sửa thì gửi chuỗi rỗng để xoá, tạo mới thì không gửi", () => {
    expect(scheduleRoomToSend({ ...base, touched: true, roomId: "" })).toBe("");
    expect(scheduleRoomToSend({ ...base, touched: true, roomId: "", editing: false })).toBeUndefined();
  });
});
