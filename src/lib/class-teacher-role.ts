import type { Class } from "@/services/class.service";

/**
 * GET /classes/me trả cả lớp mà người gọi chỉ dạy thay một buổi đang trong cửa sổ truy cập (`teacher_role: "substitute"`).
 * Người dạy thay xem được lớp (chỉ đọc) nhưng không quản lý lớp: không tạo lịch, không duyệt đơn xin phép, không có trang
 * điểm danh của lớp. Backend cũ không gửi `teacher_role` thì mọi lớp coi như được phân công (đúng nghĩa cũ của danh sách).
 */
export function isSubstituteOnlyClass(cls: Pick<Class, "teacher_role">): boolean {
  return cls.teacher_role === "substitute";
}

/** Lớp được phân công (bỏ lớp chỉ dạy thay): dùng cho mọi chỗ chọn lớp để thao tác quản lý. */
export function assignedClasses<T extends Pick<Class, "teacher_role">>(classes: T[]): T[] {
  return classes.filter((c) => !isSubstituteOnlyClass(c));
}
