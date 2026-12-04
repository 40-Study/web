import { assignedClasses } from "@/lib/class-teacher-role";
import { CONTRACT_CODE_MESSAGES } from "@/lib/contract-error-codes";
import { ApiError } from "@/lib/errors";
import { liveStartErrorMessage } from "@/lib/live-start-error-message";
import { selectableClasses } from "@/lib/class-status";
import type { Class } from "@/services/class.service";

export const START_NOW_DURATIONS = [30, 45, 60, 90, 120] as const;
export const START_NOW_DEFAULT_DURATION = 60;
export const START_NOW_TOPIC_MAX = 200;

const LAST_CLASS_KEY = "start-class-now:last-class";

/** Lớp có thể "Dạy ngay": lớp được phân công (không phải dạy thay), chưa lưu trữ. */
export function startableClasses(classes: readonly Class[]): Class[] {
  return selectableClasses(assignedClasses([...classes]));
}

/** Lớp đang xem trong URL `/teacher/classes/:id...` (null nếu không ở trang một lớp). */
export function classIdFromPathname(pathname: string | null): string | null {
  const match = /^\/teacher\/classes\/([^/]+)/.exec(pathname ?? "");
  return match ? decodeURIComponent(match[1]) : null;
}

export function readLastStartedClassId(): string | null {
  try {
    return window.localStorage.getItem(LAST_CLASS_KEY);
  } catch {
    return null;
  }
}

export function rememberStartedClassId(classId: string): void {
  try {
    window.localStorage.setItem(LAST_CLASS_KEY, classId);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất phần nhớ lớp gần nhất.
  }
}

/**
 * Lớp điền sẵn: lớp đang xem, rồi lớp vừa dạy ngay lần trước; chỉ có đúng một lớp thì tự chọn. Nhiều lớp mà không có
 * gợi ý nào thì để trống cho giảng viên tự chọn (không đoán bừa).
 */
export function pickDefaultClassId(
  classes: readonly Class[],
  preferredIds: ReadonlyArray<string | null | undefined>
): string {
  if (classes.length === 1) return classes[0].id;
  for (const id of preferredIds) {
    if (id && classes.some((c) => c.id === id)) return id;
  }
  return "";
}

/** Đường vào phòng: ưu tiên `join_url` của backend nếu là đường dẫn nội bộ `/rooms/...`, không thì dựng từ mã livestream. */
export function startedRoomHref(result: { livestream_id: string; join_url?: string }): string {
  const url = result.join_url;
  if (url && /^\/rooms\/[^/?#]+$/.test(url)) return url;
  return `/rooms/${encodeURIComponent(result.livestream_id)}`;
}

/**
 * Câu báo lỗi của "Dạy ngay". Lý do LiveKit và mã nghiệp vụ (ERR_START_NOW_TOO_LATE, ERR_CLASS_NOT_ACTIVE,
 * ERR_CLASS_NO_TEACHER, ERR_ROOM_NOT_OPEN, PLATFORM_FEE_EXPIRED) đã có câu tiếng Việt; 409 không mã là trùng giờ với
 * một buổi sắp tới của lớp nên gợi ý chọn thời lượng ngắn hơn.
 */
export function startClassNowErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409 && !CONTRACT_CODE_MESSAGES[error.code]) {
    return "Giờ này trùng với một buổi sắp tới của lớp. Hãy chọn thời lượng ngắn hơn (ví dụ 30 phút).";
  }
  return liveStartErrorMessage(error).message;
}
