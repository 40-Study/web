/**
 * Phòng live của buổi học theo lịch. Backend tự tạo phòng cho buổi lớp từ T-15 và đóng sau giờ kết thúc +15 phút;
 * trên lịch giảng viên/học viên nút "Vào phòng" hiện trong đúng khoảng đó. Mọi mốc là "giờ tường" VN (cùng hệ với
 * `ScheduleEvent.startTime` của buổi lớp và `toVnWallClock`), nên `now` cũng phải là giờ tường.
 */
import type { TimetableEntry } from "@/types/class-schedule";

/** Hiện nút từ 15 phút trước giờ bắt đầu tới 15 phút sau giờ kết thúc. */
export const ROOM_JOIN_BEFORE_MS = 15 * 60_000;
export const ROOM_JOIN_AFTER_MS = 15 * 60_000;

export interface ClassSessionRoom {
  /** Id buổi livestream = id trong `/rooms/:id`. */
  sessionId: string;
  status?: string;
}

/** Phòng của một mục thời khoá biểu; `undefined` khi buổi chưa có phòng (hoặc backend cũ chưa trả trường này). */
export function roomOf(entry: Pick<TimetableEntry, "livestream_session_id" | "livestream_status">): ClassSessionRoom | undefined {
  const sessionId = entry.livestream_session_id?.trim();
  return sessionId ? { sessionId, status: entry.livestream_status ?? undefined } : undefined;
}

/** Đường dẫn vào phòng. */
export const roomHref = (room: ClassSessionRoom) => `/rooms/${encodeURIComponent(room.sessionId)}`;

/** Có hiện "Vào phòng" lúc `now` không: có phòng, chưa đóng/huỷ, và đang trong [bắt đầu - 15 phút, kết thúc + 15 phút]. */
export function canJoinClassRoom(room: ClassSessionRoom | undefined, start: Date, end: Date, now: Date): boolean {
  if (!room) return false;
  if (room.status === "ended" || room.status === "cancelled") return false;
  const t = now.getTime();
  return t >= start.getTime() - ROOM_JOIN_BEFORE_MS && t <= end.getTime() + ROOM_JOIN_AFTER_MS;
}

/** Id các phòng đã gắn vào buổi lớp: buổi live trùng id không vẽ thêm một dòng/khối riêng (buổi lớp đã có nút vào phòng). */
export function classRoomIds(entries: Pick<TimetableEntry, "livestream_session_id">[]): Set<string> {
  const ids = new Set<string>();
  for (const e of entries) if (e.livestream_session_id) ids.add(e.livestream_session_id);
  return ids;
}
