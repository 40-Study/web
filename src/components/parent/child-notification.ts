/**
 * G27 (contract C1): thông báo cho phụ huynh khi con vắng/đi muộn/đạt thành tích. Helper thuần dùng chung cho
 * `src/lib/notification-route.ts` (trang /notifications, chuông ở header, toast websocket).
 *
 * Backend (lane BE-TRACK) ghi reference_type "user", reference_id = id con, kèm `data` (object, có thể thiếu):
 * { child_id, child_name, session_id?, late_minutes?, achievement_id?, achievement_name? }. Thiếu `data` thì nơi hiển
 * thị dùng title/content như mọi thông báo khác.
 */

export const CHILD_NOTIFICATION_TYPES = ["child_absent", "child_late", "child_achievement"] as const;

export type ChildNotificationType = (typeof CHILD_NOTIFICATION_TYPES)[number];

export const CHILD_NOTIFICATION_LABEL: Record<ChildNotificationType, string> = {
  child_absent: "Con vắng buổi học",
  child_late: "Con đi học muộn",
  child_achievement: "Con đạt thành tích mới",
};

export function isChildNotificationType(type: string): type is ChildNotificationType {
  return (CHILD_NOTIFICATION_TYPES as readonly string[]).includes(type);
}

export interface ChildNotificationTarget {
  notification_type: string;
  reference_type?: string | null;
  reference_id?: string | null;
  data?: Record<string, unknown> | null;
}

/** Id con: ưu tiên `data.child_id`, sau đó `reference_id` khi reference_type là "user". */
export function childIdOfNotification(n: ChildNotificationTarget): string | null {
  const fromData = n.data?.child_id;
  if (typeof fromData === "string" && fromData) return fromData;
  return n.reference_type === "user" && n.reference_id ? n.reference_id : null;
}

/** Đích khi bấm: vắng/muộn mở tab Điểm danh, thành tích mở trang con. Không đọc được id con thì null. */
export function childNotificationHref(n: ChildNotificationTarget): string | null {
  if (!isChildNotificationType(n.notification_type)) return null;
  const childId = childIdOfNotification(n);
  if (!childId) return null;
  const childPath = `/parent/children/${encodeURIComponent(childId)}`;
  return n.notification_type === "child_achievement" ? childPath : `${childPath}?tab=attendance`;
}
