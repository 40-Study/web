/**
 * G27 (contract C1): thông báo cho phụ huynh khi con vắng/đi muộn/đạt thành tích. Helper thuần để lane sở hữu thông
 * báo (`src/types/notification.ts`, `src/lib/notification-route.ts`) chỉ cần import, không tự đặt nhãn/đích riêng.
 *
 * Giả định đang chờ backend xác nhận: thông báo mang id con ở `reference_id` (reference_type "child"), vì
 * model Notification của web chỉ có reference_type/reference_id, không có payload JSON.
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

/** Đích khi bấm: vắng/muộn mở tab Điểm danh, thành tích mở Tổng quan. Thiếu id con thì null (nơi gọi không điều hướng). */
export function childNotificationHref(n: { notification_type: string; reference_id?: string | null }): string | null {
  if (!isChildNotificationType(n.notification_type) || !n.reference_id) return null;
  const childPath = `/parent/children/${encodeURIComponent(n.reference_id)}`;
  return n.notification_type === "child_achievement" ? childPath : `${childPath}?tab=attendance`;
}
