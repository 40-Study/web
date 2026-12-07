/**
 * Đích điều hướng cho các loại thông báo mà `getNotificationHref` (notification-route.ts) không xử lý riêng: tin nhắn, lớp
 * vừa xếp, chứng chỉ, chuỗi học, thành tích, nhắc bài/buổi, đổi người dạy, phí sàn... Mỗi loại backend đang gửi (xem
 * model.NotificationTypes) đều có một đích hợp lý theo vai; thông báo thiếu reference vẫn mở trang tổng của loại đó.
 * Trả `null` chỉ khi loại không có trang nào để mở (vd. "system" không kèm phí sàn).
 */

import { childIdOfNotification, type ChildNotificationTarget } from "@/components/parent/child-notification";
import { isOrgWorkingRole } from "@/lib/org-permissions";
import { resolveRoleAwareHref } from "@/lib/routes";

/** Vai phụ huynh không có trang học tập riêng: các thông báo của con mở tab của con, không rõ con thì về trang Gia đình. */
const FAMILY_HOME = "/settings/family";

function childTabHref(n: ChildNotificationTarget, tab?: string): string {
  const childId = childIdOfNotification(n);
  if (!childId) return FAMILY_HOME;
  const base = `/parent/children/${encodeURIComponent(childId)}`;
  return tab ? `${base}?tab=${tab}` : base;
}

/** Trang phí sàn theo vai (thông báo hết hạn/gia hạn/duyệt hoá đơn phí sàn). */
function platformFeeHref(role?: string | null): string | null {
  if (role === "SYSTEM_ADMIN") return "/admin/platform-fee";
  if (role === "TEACHER") return "/teacher/platform-fee";
  return isOrgWorkingRole(role) ? "/org/platform-fee" : null;
}

function isPlatformFeeRef(referenceType?: string | null): boolean {
  return referenceType === "platform_subscription" || referenceType === "platform_fee_invoice";
}

function classHref(classId: string, role?: string | null): string {
  if (role === "TEACHER") return `/teacher/classes/${encodeURIComponent(classId)}`;
  if (role === "PARENT") return FAMILY_HOME;
  return `/my-classes/${encodeURIComponent(classId)}`;
}

/** Trang khoá học của người đang dùng vai này (thông báo theo khoá nhưng backend chỉ gửi id, không có slug). */
function courseListHref(role?: string | null): string {
  if (role === "PARENT") return FAMILY_HOME;
  return role === "TEACHER" ? "/teacher/courses" : "/my-courses";
}

export function getFallbackNotificationHref(n: ChildNotificationTarget, role?: string | null): string | null {
  const ref = n.reference_id ? encodeURIComponent(n.reference_id) : "";
  if (isPlatformFeeRef(n.reference_type)) return platformFeeHref(role);

  switch (n.notification_type) {
    // Tin nhắn mới (gộp theo hội thoại, reference_type "conversation").
    case "new_message":
      return n.reference_type === "conversation" && ref ? `/messages?conversation=${ref}` : "/messages";
    // Xếp lớp / mở lớp (reference_type "class" hoặc "course"); phụ huynh trả hộ không có trang lớp của con.
    case "course_update":
      if (n.reference_type === "class" && ref) return classHref(n.reference_id as string, role);
      return n.reference_type === "course" ? courseListHref(role) : null;
    case "new_lesson":
    case "quiz_reminder":
      return courseListHref(role);
    case "certificate_earned":
      if (role === "PARENT") return childTabHref(n);
      return n.reference_type === "certificate" && ref ? `/certificates/${ref}` : "/certificates";
    case "achievement":
    case "point_earned":
      return role === "PARENT" ? FAMILY_HOME : "/achievements";
    case "streak":
      return role === "PARENT" ? FAMILY_HOME : resolveRoleAwareHref("/my-courses", role);
    case "promotion":
      return "/courses";
    case "payment_failed":
      return role === "PARENT" ? FAMILY_HOME : "/orders";
    case "event_reminder":
    case "session_substitute_changed":
      return resolveRoleAwareHref("/schedule", role);
    case "child_substitute_changed":
      return childTabHref(n, "schedule");
    case "child_inactive":
      return childTabHref(n);
    case "parent_invitation_sent":
    case "parent_invitation_accepted":
    case "parent_invitation_rejected":
      return FAMILY_HOME;
    // Nhắc bài / đổi hạn / kết quả gia hạn gửi học viên; phụ huynh nhận child_assignment_overdue.
    case "assignment_reminder":
    case "assignment_deadline_changed":
    case "assignment_extension_decided":
      return resolveRoleAwareHref("/my-assignments", role);
    case "child_assignment_overdue":
      return childTabHref(n, "assignments");
    // Đơn xin nghỉ của giảng viên và buổi dạy thay: mở lịch giảng dạy.
    case "teacher_leave_approved":
    case "teacher_leave_rejected":
    case "substitute_assigned":
      return "/teacher/schedule";
    default:
      return null;
  }
}
