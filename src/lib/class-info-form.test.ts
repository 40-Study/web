import { describe, expect, it } from "vitest";
import { buildClassInfoUpdate, classInfoInitialValues, validateClassInfo } from "./class-info-form";

const initial = classInfoInitialValues({
  name: "Lớp K1",
  description: "Tối thứ 4",
  max_students: 30,
  start_date: "2026-12-02T00:00:00Z",
  end_date: "2027-01-30T00:00:00Z",
});

describe("class-info-form", () => {
  it("giá trị ban đầu: ngày cắt về YYYY-MM-DD, sĩ số thành chuỗi", () => {
    expect(initial).toEqual({ name: "Lớp K1", description: "Tối thứ 4", maxStudents: "30", startDate: "2026-12-02", endDate: "2027-01-30" });
  });

  it("chỉ gửi trường đã đổi; không đổi gì -> body rỗng", () => {
    expect(buildClassInfoUpdate(initial, initial)).toEqual({});
    expect(buildClassInfoUpdate(initial, { ...initial, name: " Lớp K2 ", maxStudents: "40", endDate: "2027-02-28" })).toEqual({
      name: "Lớp K2",
      max_students: 40,
      end_date: "2027-02-28",
    });
  });

  it("ô trống không gửi (backend không xoá được trường)", () => {
    expect(buildClassInfoUpdate(initial, { ...initial, maxStudents: "", startDate: "" })).toEqual({});
  });

  it("tên 2–255 ký tự; sĩ số nguyên >= 1 và không nhỏ hơn số học viên; ngày kết thúc không trước ngày bắt đầu", () => {
    expect(validateClassInfo({ ...initial, name: "A" }, 0).name).toBeTruthy();
    expect(validateClassInfo({ ...initial, maxStudents: "0" }, 0).maxStudents).toBeTruthy();
    expect(validateClassInfo({ ...initial, maxStudents: "2.5" }, 0).maxStudents).toBeTruthy();
    expect(validateClassInfo({ ...initial, maxStudents: "10" }, 12).maxStudents).toBe(
      "Lớp đang có 12 học viên nên sĩ số tối đa không được nhỏ hơn 12."
    );
    expect(validateClassInfo({ ...initial, endDate: "2026-11-30" }, 0).endDate).toBeTruthy();
    expect(validateClassInfo(initial, 12)).toEqual({});
  });
});
