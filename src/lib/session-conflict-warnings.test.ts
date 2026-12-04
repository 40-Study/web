import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { notifySessionSaved, sessionConflictWarningsFrom } from "./session-conflict-warnings";

beforeEach(() => {
  toast.success.mockReset();
  toast.warning.mockReset();
});

describe("session-conflict-warnings", () => {
  it("bỏ qua dữ liệu thiếu trường hoặc backend cũ không có warnings", () => {
    expect(sessionConflictWarningsFrom(undefined)).toEqual([]);
    expect(sessionConflictWarningsFrom({ id: "s" })).toEqual([]);
    expect(sessionConflictWarningsFrom({ warnings: [{ type: "room" }, null, { type: "room", message: "Phòng P101 đã có buổi" }] })).toHaveLength(1);
  });

  it("không có xung đột: toast thành công", () => {
    notifySessionSaved("Đã tạo buổi học", { id: "s" });
    expect(toast.success).toHaveBeenCalledWith("Đã tạo buổi học");
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("có xung đột: toast cảnh báo liệt kê từng dòng, buổi vẫn được lưu", () => {
    notifySessionSaved("Đã tạo buổi học", { warnings: [{ type: "room", resource_name: "P101", message: "Phòng P101 đã có buổi của lớp A" }, { type: "teacher", resource_name: "Cô Lan", message: "Giảng viên Cô Lan đã có buổi của lớp B" }] });
    expect(toast.success).not.toHaveBeenCalled();
    const [title, opts] = toast.warning.mock.calls[0];
    expect(title).toContain("bị trùng lịch");
    expect(opts.description).toContain("Phòng P101 đã có buổi của lớp A; Giảng viên Cô Lan đã có buổi của lớp B");
    expect(opts.description).toContain("vẫn được lưu");
  });
});
