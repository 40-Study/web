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
 * Buổi đã được tạo nhưng phòng chưa mở (503 ERR_ROOM_NOT_OPEN): trả `session_id` của buổi đó để "Thử mở lại" đúng buổi, không
 * tạo buổi mới. null khi không phải lỗi này hoặc backend cũ không gửi `session_id`.
 */
export function roomNotOpenSessionId(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.code !== "ERR_ROOM_NOT_OPEN") return null;
  const id = error.responseBody?.session_id;
  return typeof id === "string" && id ? id : null;
}

/** Backend cũ trả 409 ERR_CONFLICT chung cho cả trùng lớp lẫn trùng giờ của giảng viên: không biết là loại nào thì nói trung lập. */
const NEUTRAL_OVERLAP =
  "Giờ này trùng với một buổi học khác của lớp hoặc của bạn. Hãy kết thúc buổi đang diễn ra hoặc chọn giờ khác.";

/**
 * Câu báo lỗi của "Dạy ngay". Câu của backend được ưu tiên (mã nghiệp vụ và lý do LiveKit đều có câu tiếng Việt dự phòng).
 * Chỉ khi trùng với buổi của CHÍNH LỚP mới gợi ý thời lượng ngắn hơn; trùng với buổi của giảng viên ở lớp khác thì
 * rút ngắn không giúp được gì.
 */
export function startClassNowErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    if (error.code === "ERR_START_NOW_CLASS_OVERLAP") {
      const message = liveStartErrorMessage(error).message;
      // Câu của backend thường đã kết thúc bằng gợi ý này: không lặp lại.
      return /ngắn hơn/.test(message) ? message : `${message} Hãy chọn thời lượng ngắn hơn (ví dụ 30 phút).`;
    }
    if (!CONTRACT_CODE_MESSAGES[error.code]) return NEUTRAL_OVERLAP;
  }
  const message = liveStartErrorMessage(error).message;
  // Phòng chưa mở vì LiveKit: câu theo lý do (reason) và nhắc rằng buổi đã được tạo, chỉ cần thử mở lại.
  if (roomNotOpenSessionId(error) && !/đã được tạo/.test(message)) {
    return `${message} Buổi học đã được tạo, bấm "Thử mở lại" để mở phòng cho đúng buổi này.`;
  }
  return message;
}
