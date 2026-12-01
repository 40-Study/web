import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import type { OpenClass } from "@/services/open-class.service";
import {
  classConflictMessage,
  classPickStatus,
  conflictClassName,
  enrolledClassLabel,
  formatClassDates,
  formatNextSession,
  formatScheduleLine,
  isClassConflictError,
  isClassPickBlocking,
  seatsLabel,
  splitCourseClassVars,
  unavailablePickedClassNames,
  weekdayShort,
} from "./class-selection";

const openClass = (over: Partial<OpenClass> = {}): OpenClass => ({
  id: "k1",
  name: "Lớp tối",
  max_students: 30,
  student_count: 12,
  seats_left: 18,
  is_full: false,
  teachers: [],
  schedules: [],
  next_session: null,
  is_member: false,
  ...over,
});

describe("nhãn lịch học", () => {
  it("day_of_week 0 = Chủ nhật, 1 = Thứ 2 … 6 = Thứ 7", () => {
    expect([0, 1, 2, 6].map(weekdayShort)).toEqual(["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 7"]);
  });

  it("dòng lịch: giờ cắt giây, có phòng thì nối '· Phòng …'", () => {
    expect(formatScheduleLine({ day_of_week: 1, start_time: "19:00:00", end_time: "21:00", room: "A1" })).toBe(
      "Thứ 2, 19:00–21:00 · Phòng A1"
    );
    expect(formatScheduleLine({ day_of_week: 0, start_time: "08:30", end_time: "10:00", room: null })).toBe(
      "Chủ nhật, 08:30–10:00"
    );
  });

  it("buổi gần nhất: thứ tính từ chuỗi ngày, không lệch theo múi giờ máy", () => {
    // 2026-12-02 là Thứ 4.
    expect(formatNextSession({ date: "2026-12-02", start_time: "19:00", end_time: "21:00" })).toBe(
      "Thứ 4, 02/12/2026 · 19:00–21:00"
    );
    expect(formatNextSession({ date: "2026-12-02T00:00:00Z", start_time: "19:00", end_time: "21:00" })).toContain("Thứ 4");
  });

  it("khoảng ngày: đủ hai đầu, chỉ ngày bắt đầu, hoặc không có", () => {
    expect(formatClassDates({ start_date: "2026-12-01", end_date: "2027-03-01" })).toBe("01/12/2026 – 01/03/2027");
    expect(formatClassDates({ start_date: "2026-12-01", end_date: null })).toBe("Từ 01/12/2026");
    expect(formatClassDates({ start_date: null, end_date: null })).toBeNull();
  });

  it("số chỗ: còn N / không giới hạn / đã đủ chỗ", () => {
    expect(seatsLabel({ is_full: false, seats_left: 18 })).toBe("Còn 18 chỗ");
    expect(seatsLabel({ is_full: false, seats_left: null })).toBe("Không giới hạn");
    expect(seatsLabel({ is_full: true, seats_left: 0 })).toBe("Đã đủ chỗ");
  });
});

describe("classPickStatus", () => {
  it("chưa có danh sách (đang tải/lỗi) -> unknown, không khẳng định gì", () => {
    expect(classPickStatus(null, undefined)).toBe("unknown");
  });

  it("backend không có endpoint (null) -> không bắt chọn dù có id cũ", () => {
    expect(classPickStatus(null, null)).toBe("not-required");
  });

  it("có lớp còn chỗ mà chưa chọn -> needs-pick (chặn)", () => {
    const status = classPickStatus(null, [openClass()]);
    expect(status).toBe("needs-pick");
    expect(isClassPickBlocking(status)).toBe(true);
  });

  it("mọi lớp đã đầy hoặc không có lớp -> không bắt chọn", () => {
    expect(classPickStatus(null, [openClass({ is_full: true })])).toBe("not-required");
    expect(classPickStatus(null, [])).toBe("not-required");
  });

  it("đã chọn lớp còn chỗ -> ok", () => {
    expect(classPickStatus("k1", [openClass()])).toBe("ok");
  });

  it("đã chọn nhưng lớp hết chỗ, hoặc biến mất khỏi danh sách mở -> invalid (chặn)", () => {
    expect(classPickStatus("k1", [openClass({ is_full: true })])).toBe("invalid");
    expect(classPickStatus("k1", [openClass({ id: "k2" })])).toBe("invalid");
    expect(isClassPickBlocking("invalid")).toBe(true);
  });

  it("lớp đầy nhưng người gọi đã là thành viên -> vẫn ok", () => {
    expect(classPickStatus("k1", [openClass({ is_full: true, is_member: true })])).toBe("ok");
  });

  it("khoá theo lớp không còn lớp chọn được -> no-open-class (chặn), kể cả khi đã chọn lớp nay hết chỗ", () => {
    expect(classPickStatus(null, [], "cohort")).toBe("no-open-class");
    expect(classPickStatus(null, [openClass({ is_full: true })], "cohort")).toBe("no-open-class");
    expect(classPickStatus("k1", [openClass({ is_full: true })], "cohort")).toBe("no-open-class");
    expect(isClassPickBlocking("no-open-class")).toBe(true);
  });

  it("khoá theo lớp còn lớp / khoá tự học / thiếu delivery_mode: giữ luật cũ", () => {
    expect(classPickStatus(null, [openClass()], "cohort")).toBe("needs-pick");
    expect(classPickStatus("k1", [openClass()], "cohort")).toBe("ok");
    expect(classPickStatus("k1", [openClass({ is_full: true, is_member: true })], "cohort")).toBe("ok");
    expect(classPickStatus(null, [], "self_paced")).toBe("not-required");
    expect(classPickStatus(null, [], undefined)).toBe("not-required");
    expect(classPickStatus(null, null, "cohort")).toBe("not-required");
  });
});

describe("lỗi chọn lớp", () => {
  it("nhận CLASS_FULL (409) và CLASS_NOT_OPEN (400), không nhận lỗi khác", () => {
    expect(isClassConflictError(new ApiError(409, "CLASS_FULL", "x"))).toBe(true);
    expect(isClassConflictError(new ApiError(400, "CLASS_NOT_OPEN", "x"))).toBe(true);
    expect(isClassConflictError(new ApiError(409, "COURSE_NOT_FOR_SALE", "x"))).toBe(false);
    expect(isClassConflictError(new Error("boom"))).toBe(false);
  });

  it("câu báo nêu tên lớp và nguyên nhân theo mã lỗi", () => {
    expect(classConflictMessage(["Lớp tối"], new ApiError(409, "CLASS_FULL", "x"))).toBe(
      "Lớp Lớp tối vừa hết chỗ, chọn lớp khác trong giỏ hàng."
    );
    expect(classConflictMessage([], new ApiError(400, "CLASS_NOT_OPEN", "x"))).toBe(
      "Một lớp bạn chọn không còn mở đăng ký, chọn lớp khác trong giỏ hàng."
    );
  });

  it("chỉ gọi tên các lớp ĐÃ CHỌN mà bản tải mới cho thấy hết chỗ", () => {
    const items = [
      { course_id: "c1", class_id: "k1", class_name: "Lớp tối" },
      { course_id: "c2", class_id: "k9", class_name: "Lớp sáng" },
    ];
    const names = unavailablePickedClassNames(items, {
      c1: [openClass({ is_full: true })],
      c2: [openClass({ id: "k9" })],
    });
    expect(names).toEqual(["Lớp tối"]);
  });
});

describe("splitCourseClassVars", () => {
  it("chuỗi = không chọn lớp; object mang classId", () => {
    expect(splitCourseClassVars("c1")).toEqual({ courseId: "c1", classId: null });
    expect(splitCourseClassVars({ courseId: "c1", classId: "k1" })).toEqual({ courseId: "c1", classId: "k1" });
    expect(splitCourseClassVars({ courseId: "c1" })).toEqual({ courseId: "c1", classId: null });
  });
});

describe("conflictClassName (tên lớp từ body lỗi của backend)", () => {
  const err = (body?: Record<string, unknown>) => new ApiError(409, "CLASS_FULL", "x", undefined, body);

  it("ưu tiên class_name trong body", () => {
    expect(conflictClassName(err({ class_id: "k1", class_name: "  Lớp tối " }))).toBe("Lớp tối");
  });

  it("body chỉ có class_id: tra trong các lớp web đã biết", () => {
    expect(conflictClassName(err({ class_id: "k2" }), [{ class_id: "k1", class_name: "A" }, { class_id: "k2", class_name: "B" }])).toBe("B");
  });

  it("không xác định được (không body / id lạ / tên rỗng) -> undefined, không đoán", () => {
    expect(conflictClassName(err())).toBeUndefined();
    expect(conflictClassName(err({ class_id: "k9" }), [{ class_id: "k1", class_name: "A" }])).toBeUndefined();
    expect(conflictClassName(err({ class_name: "   " }))).toBeUndefined();
    expect(conflictClassName(err({ class_name: 42 }))).toBeUndefined();
  });

  it("classConflictMessage đổi được nơi chọn lại", () => {
    expect(classConflictMessage(["Lớp tối"], err(), "ở trang khoá học rồi đặt lại")).toBe(
      "Lớp Lớp tối vừa hết chỗ, chọn lớp khác ở trang khoá học rồi đặt lại."
    );
  });
});

describe("enrolledClassLabel", () => {
  const mine = { class_id: "k1", class_name: "Lớp cũ", status: "active", is_ended: false };

  it("my-class có lớp: member (kèm ended khi lớp đã kết thúc), bất kể danh sách lớp mở", () => {
    expect(enrolledClassLabel({ supported: true, myClass: mine }, undefined)).toEqual({ kind: "member", name: "Lớp cũ" });
    expect(enrolledClassLabel({ supported: true, myClass: { ...mine, is_ended: true } }, [])).toEqual({
      kind: "member",
      name: "Lớp cũ",
      ended: true,
    });
  });

  it("không ở lớp nào + khoá có lớp mở -> pending; khoá không có lớp mở / không có endpoint -> null", () => {
    const none = { supported: true as const, myClass: null };
    expect(enrolledClassLabel(none, [openClass()])).toEqual({ kind: "pending" });
    expect(enrolledClassLabel(none, [])).toBeNull();
    expect(enrolledClassLabel(none, null)).toBeNull();
    expect(enrolledClassLabel(none, undefined)).toBeNull();
  });

  it("chưa biết (my-class đang tải / lỗi): null, KHÔNG nói 'chờ xếp lớp'", () => {
    expect(enrolledClassLabel(undefined, [openClass()])).toBeNull();
  });

  it("backend cũ (404): quay về is_member; không có thì pending", () => {
    expect(enrolledClassLabel({ supported: false }, [openClass({ is_member: true })])).toEqual({ kind: "member", name: "Lớp tối" });
    expect(enrolledClassLabel({ supported: false }, [openClass()])).toEqual({ kind: "pending" });
  });
});
