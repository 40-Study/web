/**
 * Form "Sửa thông tin lớp" (PUT /classes/:classId): giá trị ban đầu, kiểm hợp lệ và dựng body chỉ gồm trường đã đổi.
 * Thuần hàm, không đụng React/mạng.
 *
 * Luật theo backend (dto.UpdateClassDTO): tên 2–255 ký tự, max_students >= 1, ngày dạng YYYY-MM-DD. Mô tả xoá được (gửi
 * chuỗi rỗng); sĩ số và hai ngày thì KHÔNG xoá được (trường vắng = "không đổi"), nên ô đã có giá trị mà bị xoá trắng là lỗi
 * của ô, không lặng lẽ bỏ qua. Thêm ở web: sĩ số tối đa không nhỏ hơn số học viên đang có, ngày kết thúc không trước ngày bắt đầu.
 */

import { parseClassCapacity } from "@/lib/class-capacity";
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

export const CANNOT_CLEAR_CAPACITY = "Không xoá được sĩ số đã đặt, hãy chọn giá trị khác.";
export const CANNOT_CLEAR_DATE = "Không xoá được ngày đã đặt, hãy chọn ngày khác.";

/** `initial`: giá trị lúc mở hộp; có thì ô sĩ số/ngày đã có giá trị mà bị xoá trắng sẽ báo lỗi (backend không xoá được). */
export function validateClassInfo(values: ClassInfoValues, studentCount: number, initial?: ClassInfoValues): ClassInfoErrors {
  const errors: ClassInfoErrors = {};
  if (initial) {
    if (initial.maxStudents && !values.maxStudents.trim()) errors.maxStudents = CANNOT_CLEAR_CAPACITY;
    if (initial.startDate && !values.startDate) errors.startDate = CANNOT_CLEAR_DATE;
    if (initial.endDate && !values.endDate) errors.endDate = CANNOT_CLEAR_DATE;
  }
  const name = values.name.trim();
  if (name.length < 2) errors.name = "Tên lớp cần ít nhất 2 ký tự.";
  else if (name.length > 255) errors.name = "Tên lớp tối đa 255 ký tự.";

  const capacity = parseClassCapacity(values.maxStudents);
  if (capacity.kind !== "empty" && !errors.maxStudents) {
    if (capacity.kind === "invalid") errors.maxStudents = "Sĩ số tối đa phải là số nguyên từ 1 trở lên.";
    else if (capacity.value < studentCount)
      errors.maxStudents = `Lớp đang có ${studentCount} học viên nên sĩ số tối đa không được nhỏ hơn ${studentCount}.`;
  }

  if (values.startDate && values.endDate && values.endDate < values.startDate && !errors.endDate)
    errors.endDate = "Ngày kết thúc không được trước ngày bắt đầu.";
  return errors;
}

/** Body PUT chỉ gồm trường đã đổi so với giá trị ban đầu (rỗng = không đổi, backend không xoá được trường). */
export function buildClassInfoUpdate(initial: ClassInfoValues, values: ClassInfoValues): UpdateClassDTO {
  const body: UpdateClassDTO = {};
  const name = values.name.trim();
  if (name !== initial.name.trim()) body.name = name;
  if (values.description.trim() !== initial.description.trim()) body.description = values.description.trim();
  // So theo số đã đọc: " 30" so với "30" là không đổi; ô không hợp lệ đã bị validateClassInfo chặn nên không gửi.
  const capacity = parseClassCapacity(values.maxStudents);
  const initialCapacity = parseClassCapacity(initial.maxStudents);
  if (capacity.kind === "valid" && (initialCapacity.kind !== "valid" || capacity.value !== initialCapacity.value))
    body.max_students = capacity.value;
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
