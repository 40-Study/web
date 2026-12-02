/**
 * Form "Sửa thông tin lớp" (PUT /classes/:classId): giá trị ban đầu, kiểm hợp lệ và dựng body chỉ gồm trường đã đổi.
 * Thuần hàm, không đụng React/mạng.
 *
 * Luật theo backend (dto.UpdateClassDTO): tên 2–255 ký tự, max_students >= 1, ngày dạng YYYY-MM-DD. Trường bỏ trống
 * không gửi (backend coi trường vắng là "không đổi", không xoá được). Thêm ở web: sĩ số tối đa không nhỏ hơn số học viên
 * đang có, ngày kết thúc không trước ngày bắt đầu.
 */

import { toDateOnly } from "@/lib/class-schedule-validation";
import { ApiError } from "@/lib/errors";
import type { Class, UpdateClassDTO } from "@/services/class.service";

export interface ClassInfoValues {
  name: string;
  description: string;
  /** Chuỗi của ô số; rỗng = không đặt giới hạn mới. */
  maxStudents: string;
  startDate: string;
  endDate: string;
}

export type ClassInfoErrors = Partial<Record<keyof ClassInfoValues, string>>;

export function classInfoInitialValues(cls: Pick<Class, "name" | "description" | "max_students" | "start_date" | "end_date">): ClassInfoValues {
  return {
    name: cls.name ?? "",
    description: cls.description ?? "",
    maxStudents: cls.max_students ? String(cls.max_students) : "",
    startDate: toDateOnly(cls.start_date),
    endDate: toDateOnly(cls.end_date),
  };
}

export function validateClassInfo(values: ClassInfoValues, studentCount: number): ClassInfoErrors {
  const errors: ClassInfoErrors = {};
  const name = values.name.trim();
  if (name.length < 2) errors.name = "Tên lớp cần ít nhất 2 ký tự.";
  else if (name.length > 255) errors.name = "Tên lớp tối đa 255 ký tự.";

  if (values.maxStudents.trim()) {
    const max = Number(values.maxStudents);
    if (!Number.isInteger(max) || max < 1) errors.maxStudents = "Sĩ số tối đa phải là số nguyên từ 1 trở lên.";
    else if (max < studentCount)
      errors.maxStudents = `Lớp đang có ${studentCount} học viên nên sĩ số tối đa không được nhỏ hơn ${studentCount}.`;
  }

  if (values.startDate && values.endDate && values.endDate < values.startDate)
    errors.endDate = "Ngày kết thúc không được trước ngày bắt đầu.";
  return errors;
}

/** Body PUT chỉ gồm trường đã đổi so với giá trị ban đầu (rỗng = không đổi, backend không xoá được trường). */
export function buildClassInfoUpdate(initial: ClassInfoValues, values: ClassInfoValues): UpdateClassDTO {
  const body: UpdateClassDTO = {};
  const name = values.name.trim();
  if (name !== initial.name.trim()) body.name = name;
  if (values.description.trim() !== initial.description.trim()) body.description = values.description.trim();
  if (values.maxStudents.trim() && values.maxStudents.trim() !== initial.maxStudents) body.max_students = Number(values.maxStudents);
  if (values.startDate && values.startDate !== initial.startDate) body.start_date = values.startDate;
  if (values.endDate && values.endDate !== initial.endDate) body.end_date = values.endDate;
  return body;
}

/**
 * Lỗi hợp lệ backend trả cho PUT /classes/:classId (422) -> câu tiếng Việt gắn vào đúng ô của form.
 * `null` = không phải lỗi của một ô (nơi gọi báo chung trong hộp).
 */
export function classInfoServerFieldError(error: unknown, studentCount: number): ClassInfoErrors | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === "CLASS_CAPACITY_BELOW_ENROLLED")
    return {
      maxStudents:
        studentCount > 0
          ? `Lớp đang có ${studentCount} học viên nên sĩ số tối đa không được nhỏ hơn ${studentCount}.`
          : "Sĩ số tối đa không được nhỏ hơn số học viên đang có trong lớp.",
    };
  if (error.code === "CLASS_INVALID_DATE_RANGE") return { endDate: "Ngày kết thúc không được trước ngày bắt đầu." };
  return null;
}
