/**
 * Notification types matching backend notification object shape
 */

export type NotificationType =
  | "course_update"
  | "new_lesson"
  | "quiz_reminder"
  | "lesson_reminder"
  // Backend tự mở phòng live của buổi lớp ở T-15: reference_type "livestream", reference_id = id buổi live (= /rooms/:id).
  | "live_room_opened"
  | "certificate_earned"
  | "payment_success"
  | "payment_failed"
  | "promotion"
  | "system"
  | "achievement"
  | "streak"
  | "point_earned"
  // Bạn bè và nhóm (plans/260930-groups-friends/contract-api.md §1)
  | "friend_request"
  | "friend_accepted"
  | "group_added"
  // Thông báo phụ huynh về con (contract C1, G27): xem components/parent/child-notification.ts
  | "child_absent"
  | "child_late"
  | "child_achievement"
  | "child_distracted"
  // Xin phép vắng (backend #164): created -> giảng viên lớp; approved/rejected -> phụ huynh đang liên kết + học sinh;
  // child_absence_requested -> phụ huynh khi con tự gửi đơn (chỉ báo, giảng viên duyệt).
  // reference_type "absence_request", reference_id = id đơn; data.child_id = học sinh.
  | "absence_request_created"
  | "absence_request_approved"
  | "absence_request_rejected"
  | "child_absence_requested"
  // Bài tập / điểm (backend #281, #283, #284). assignment_published -> học viên; assignment_extension_requested -> giảng
  // viên lớp (reference extension_request, data.assignment_id); grade_published -> học viên; child_grade_published ->
  // phụ huynh có quyền xem điểm (data.child_id).
  | "assignment_published"
  | "assignment_extension_requested"
  | "grade_published"
  | "child_grade_published"
  // Nhận xét sau buổi học (reference_type "session_evaluation", reference_id = id nhận xét): session_evaluated -> học viên
  // (cũng khi phụ huynh để lời nhắn); child_session_evaluated -> phụ huynh (data.child_id).
  | "session_evaluated"
  | "child_session_evaluated"
  // Tổ chức thêm người dùng làm thành viên / cấp thêm vai (backend POST /users/:id/org-roles). reference_type
  // "organization", reference_id = id tổ chức; data = { organization_id, organization_name, role_names, is_new_member }.
  | "org_member_added";

export interface Notification {
  id: string;
  title: string;
  content: string;
  notification_type: NotificationType;
  reference_type: string | null;
  reference_id: string | null;
  /** Payload tuỳ chọn theo loại (vd. thông báo về con: child_id, child_name, late_minutes...). Có thể thiếu. */
  data?: Record<string, unknown> | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  notifications: Notification[];
  total: number;
  unread_count: number;
  page: number;
  page_size: number;
}

export interface UnreadCountResponse {
  unread_count: number;
}
