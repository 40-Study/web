/**
 * Đích điều hướng của các thông báo bạn bè/nhóm (plans/260930-groups-friends/contract-api.md §1).
 * Toast realtime (`use-notification-socket`) và trang /notifications dùng CHUNG hàm này để hai nơi
 * không lệch nhau. Loại thông báo khác (course/class/assignment) giữ cách xử lý cũ ở nơi gọi.
 */

import { getFallbackNotificationHref } from "@/lib/notification-route-fallbacks";
import { isOrgWorkingRole } from "@/lib/org-permissions";
import { getRoleHomeRoute, resolveRoleAwareHref } from "@/lib/routes";
import { childIdOfNotification, childNotificationHref, isChildNotificationType } from "@/components/parent/child-notification";

export interface NotificationTarget {
  notification_type: string;
  reference_type?: string | null;
  reference_id?: string | null;
  data?: Record<string, unknown> | null;
}

/**
 * Trả `null` khi loại thông báo không thuộc nhóm bạn bè/nhóm hoặc thiếu dữ liệu để dựng đường dẫn.
 * `role` = vai đang dùng (đã chuẩn hoá, vd. "TEACHER"); chỉ cần cho các loại chung mà đích tuỳ vai.
 * `userId` = id người đang đăng nhập: thông báo về đơn xin nghỉ có `data.child_id` trùng id này là đơn của CHÍNH mình (học
 * sinh), khác thì là của con (phụ huynh) — không đoán theo vai.
 */
export function getNotificationHref(n: NotificationTarget, role?: string | null, userId?: string | null): string | null {
  // G27: con vắng/muộn/thành tích -> trang của con (id đọc từ data.child_id hoặc reference_id "user").
  if (isChildNotificationType(n.notification_type)) return childNotificationHref(n);
  if (n.notification_type === "lesson_reminder") {
    if (n.reference_type === "child_schedule") return n.reference_id ? `/parent/children/${n.reference_id}?tab=schedule` : null;
    if (n.reference_type === "teacher_schedule") return "/teacher/schedule";
    // Round 2: giảng viên đang dùng vai giảng viên bấm thông báo học viên -> /schedule bị guard đá lại; về lịch giảng dạy.
    if (n.reference_type === "student_schedule") return resolveRoleAwareHref("/schedule", role);
    if (n.reference_type === "livestream") return n.reference_id ? `/rooms/${n.reference_id}` : null;
  }
  // Thông báo về một phòng live bất kể loại (nhắc học, "phòng đã mở"...): mở thẳng /rooms/:id; trang phòng tự nói
  // buổi chưa bắt đầu / đã kết thúc.
  if (n.reference_type === "livestream" && n.reference_id) return `/rooms/${n.reference_id}`;
  // Admin duyệt/từ chối khoá (contract-be1 ADM-N1): notification_type "course_update" nhưng đích nằm ở
  // reference_type. /courses/<id> công khai không tồn tại với khoá chưa xuất bản/bị từ chối.
  if (n.reference_type === "course_review") {
    return n.reference_id ? `/teacher/courses/${n.reference_id}` : null;
  }
  // Phí sàn (đăng ký/hoá đơn): payment_success và system cùng mở trang phí sàn của vai, không phải ví/đơn hàng.
  if (n.reference_type === "platform_subscription" || n.reference_type === "platform_fee_invoice") {
    const href = getFallbackNotificationHref(n, role);
    if (href) return href;
  }
  // Thanh toán chuyển khoản vừa được xác nhận (backend payment_completion_notifier): ví xu, hoặc đơn hàng. Phụ huynh trả hộ
  // nhận cùng thông báo về đơn của con nhưng không có trang đơn riêng: về trang Gia đình để chọn con.
  if (n.notification_type === "payment_success") {
    if (n.reference_type === "coin_purchase") return "/coins";
    if (n.reference_type === "order") return role === "PARENT" ? "/settings/family" : "/orders";
  }
  // Q4-T12: thông báo của giảng viên ("Có học viên mới ghi danh", "Khoá học của bạn có đánh giá mới", "Doanh thu ...")
  // là loại chung (course_update + reference_type "course", payment_success) nên đích tuỳ vai đang dùng. Chỉ các
  // loại phía giảng viên: thông báo KHÔNG lọc theo vai, nên người nhiều vai đang dùng vai giảng viên vẫn nhận thông
  // báo học viên (new_lesson, quiz_reminder, certificate_earned...) cũng mang reference_type "course" của khoá họ HỌC.
  if (role === "TEACHER") {
    if (n.notification_type === "course_update" && n.reference_type === "course" && n.reference_id) {
      return `/teacher/courses/${n.reference_id}`;
    }
    if (n.notification_type === "payment_success") return "/teacher/wallet";
    // Q5-T10: "Nhắc chuẩn bị bài kiểm tra chương mới" gửi cho giảng viên cùng loại quiz_reminder với học viên;
    // vai giảng viên mở trang quản lý khoá, học viên vẫn không có đích (xử lý ở nơi gọi).
    if (n.notification_type === "quiz_reminder" && n.reference_type === "course" && n.reference_id) {
      return `/teacher/courses/${n.reference_id}`;
    }
  }
  switch (n.notification_type) {
    // Xin phép vắng (backend #164): giảng viên mở danh sách đơn chờ duyệt. Thông báo cho phụ huynh hiện chỉ có id ĐƠN; có
    // `data.child_id` (nếu backend thêm) thì mở thẳng tab "Xin phép vắng" của con, không thì về trang Gia đình để chọn con.
    case "absence_request_created":
      return "/teacher/absence-requests";
    // Kết quả duyệt gửi cả học sinh (đơn của mình) và phụ huynh; con tự gửi đơn thì phụ huynh nhận child_absence_requested.
    case "absence_request_approved":
    case "absence_request_rejected":
    case "child_absence_requested": {
      const childId = typeof n.data?.child_id === "string" ? n.data.child_id : "";
      if (childId && userId && childId === userId) return "/my-absence-requests";
      if (childId) return `/parent/children/${childId}?tab=absence`;
      // Thông báo cũ không có data: học sinh không có trang Gia đình để chọn con.
      return role === "STUDENT" && n.notification_type !== "child_absence_requested" ? "/my-absence-requests" : "/settings/family";
    }
    // Học viên xin gia hạn bài: giảng viên mở thẳng tab "Gia hạn" của bài (data.assignment_id) để duyệt.
    case "assignment_extension_requested": {
      const assignmentId = typeof n.data?.assignment_id === "string" ? n.data.assignment_id : "";
      return assignmentId ? `/teacher/assignments/${encodeURIComponent(assignmentId)}?tab=extensions` : null;
    }
    case "assignment_published":
      return resolveRoleAwareHref("/my-assignments", role);
    case "grade_published":
      return resolveRoleAwareHref("/my-grades", role);
    case "child_grade_published": {
      const childId = childIdOfNotification(n);
      return childId ? `/parent/children/${encodeURIComponent(childId)}?tab=grades` : "/settings/family";
    }
    // Nhận xét sau buổi học: reference_id = id nhận xét, mở thẳng chi tiết (?evaluation=). Học viên: /my-evaluations; phụ
    // huynh: tab "Nhận xét buổi học" của con (data.child_id).
    case "session_evaluated":
      return n.reference_id ? `/my-evaluations?evaluation=${encodeURIComponent(n.reference_id)}` : "/my-evaluations";
    case "child_session_evaluated": {
      const childId = childIdOfNotification(n);
      if (!childId) return "/settings/family";
      const evaluation = n.reference_id ? `&evaluation=${encodeURIComponent(n.reference_id)}` : "";
      return `/parent/children/${encodeURIComponent(childId)}?tab=evaluations${evaluation}`;
    }
    // Tổ chức thêm mình / cấp thêm vai: có vai làm việc (chủ, quản trị, giáo vụ, kế toán) thì mở khu /org; vai giảng viên,
    // học viên hay vai tự đặt không có khu /org (guard sẽ đá ra /403) nên về trang chủ của vai đang dùng.
    case "org_member_added": {
      const roleNames = Array.isArray(n.data?.role_names) ? n.data.role_names : [];
      const hasWorkingRole = roleNames.some((r) => typeof r === "string" && isOrgWorkingRole(r.trim().toUpperCase()));
      return hasWorkingRole ? "/org" : getRoleHomeRoute(role);
    }
    case "friend_request":
      return "/friends?tab=requests";
    case "friend_accepted":
      // reference_id = id người vừa chấp nhận (reference_type "user").
      return n.reference_id ? `/profile/${n.reference_id}` : null;
    case "group_added":
      // Payload chỉ có id nhóm, không có slug nên chỉ về danh sách nhóm (contract §1).
      return "/groups";
    default:
      // Loại còn lại (tin nhắn, lớp, chứng chỉ, chuỗi học, đổi người dạy...): bảng đích theo vai ở module riêng.
      return getFallbackNotificationHref(n, role);
  }
}

/** Loại thông báo làm thay đổi dữ liệu bạn bè (badge lời mời, danh sách bạn) cần làm mới cache. */
export function isFriendNotification(notificationType: string): boolean {
  return notificationType === "friend_request" || notificationType === "friend_accepted";
}
