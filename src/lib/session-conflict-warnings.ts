/**
 * Buổi học của lớp thuộc tổ chức (tạo/sửa) trả `warnings: [{ type: "teacher" | "room", resource_name, message, other }]` khi
 * trùng giờ với buổi khác cùng giảng viên hoặc cùng phòng. Chỉ là cảnh báo: buổi đã được lưu. Lớp cá nhân và backend cũ
 * không có trường này -> không cảnh báo.
 */
import { toast } from "sonner";

export interface SessionConflictWarning {
  type: "teacher" | "room";
  resource_name: string;
  message: string;
}

/** Chỉ giữ phần tử đủ trường (dữ liệu lạ không làm toast hiện "undefined"). */
export function sessionConflictWarningsFrom(session: unknown): SessionConflictWarning[] {
  const raw = (session as { warnings?: unknown } | null | undefined)?.warnings;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (w): w is SessionConflictWarning =>
      !!w && typeof w === "object" && typeof (w as SessionConflictWarning).message === "string" && typeof (w as SessionConflictWarning).type === "string",
  );
}

/** Toast thành công; có xung đột thì đổi sang toast cảnh báo kèm từng dòng (buổi vẫn được lưu). */
export function notifySessionSaved(message: string, session: unknown) {
  const warnings = sessionConflictWarningsFrom(session);
  if (warnings.length === 0) {
    toast.success(message);
    return;
  }
  toast.warning(`${message}, nhưng bị trùng lịch`, {
    description: `${warnings.map((w) => w.message).join("; ")}. Buổi vẫn được lưu, hãy kiểm tra lại nếu không cố ý.`,
    duration: 10000,
  });
}
