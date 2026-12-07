/**
 * Audit log — nhật ký hoạt động.
 * - Quản trị (contract C2, quyền SYSTEM_SETTINGS_MANAGE): GET /admin/audit-logs, GET /admin/audit-logs/actions.
 * - Tổ chức (GD0 B0c, quyền ORG_AUDIT_VIEW trong tổ chức đang chọn): GET /organizations/:organization_id/audit-logs
 *   (+ /actions). Cùng query và response với bản quản trị nhưng chỉ có dòng của tổ chức đó; người ngoài tổ chức bị che
 *   phía server (actor "Quản trị hệ thống", email rỗng, ip null; tên đối tượng ngoài tổ chức bị bỏ khỏi metadata).
 * Đối chiếu backend internal/dto/audit_log_dto.go (đóng băng bởi contract.md).
 */

import { api } from "@/lib/api-client";

export interface AuditActor {
  id: string;
  name: string;
  /** "" khi nhật ký tổ chức che người thực hiện ngoài tổ chức. */
  email: string;
}

export interface AuditLogItem {
  id: string;
  created_at: string;
  /** null khi tài khoản người thao tác không còn. */
  actor: AuditActor | null;
  action: string;
  /** "" với hành động không có đối tượng đích (vd gửi thông báo hàng loạt). */
  target_type: string;
  target_id: string | null;
  status_code: number;
  /** null khi không ghi được, hoặc nhật ký tổ chức che người thực hiện ngoài tổ chức. */
  ip: string | null;
  metadata: Record<string, unknown> | null;
  /** Nhật ký tổ chức (backend B0d, tuỳ chọn): người thực hiện ngoài tổ chức đã bị che. */
  actor_masked?: boolean;
  /** Nhật ký tổ chức (backend B0d, tuỳ chọn): tên đối tượng ngoài tổ chức đã bị bỏ. */
  target_masked?: boolean;
}

export interface AuditLogList {
  items: AuditLogItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface AuditLogParams {
  page?: number;
  page_size?: number;
  action?: string;
  actor_id?: string;
  target_type?: string;
  target_id?: string;
  /** RFC3339 hoặc YYYY-MM-DD. */
  from?: string;
  to?: string;
}

type Envelope<T> = { message: string; data: T };

/** Bỏ tham số rỗng để không gửi `?action=&actor_id=` (backend coi rỗng là không lọc, nhưng URL gọn hơn). */
function compact(params?: AuditLogParams): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== "") out[key] = value;
  }
  return out;
}

/** Nguồn nhật ký: toàn hệ thống (trang quản trị) hoặc một tổ chức (trang /org/audit-logs). */
export type AuditLogScope = { kind: "admin" } | { kind: "org"; orgId: string };

export const ADMIN_AUDIT_SCOPE: AuditLogScope = { kind: "admin" };

function orgAuditBase(orgId: string): string {
  return `/organizations/${encodeURIComponent(orgId)}/audit-logs`;
}

export const auditLogService = {
  /** GET /admin/audit-logs — mới nhất trước. */
  list: (params?: AuditLogParams) =>
    api
      .get<Envelope<AuditLogList>>("/admin/audit-logs", { params: compact(params) })
      .then((r) => r.data.data),

  /** GET /admin/audit-logs/actions — mã hành động hợp lệ (SSOT backend) cho ô lọc. */
  actions: () =>
    api.get<Envelope<string[]>>("/admin/audit-logs/actions").then((r) => r.data.data),

  /** GET /organizations/:organization_id/audit-logs — nhật ký của một tổ chức, mới nhất trước. */
  listForOrg: (orgId: string, params?: AuditLogParams) =>
    api
      .get<Envelope<AuditLogList>>(orgAuditBase(orgId), { params: compact(params) })
      .then((r) => r.data.data),

  /** GET /organizations/:organization_id/audit-logs/actions — mã hành động lọc được của nhật ký tổ chức. */
  actionsForOrg: (orgId: string) =>
    api.get<Envelope<string[]>>(`${orgAuditBase(orgId)}/actions`).then((r) => r.data.data),
};

/** Nhãn tiếng Việt theo mã hành động (khoá = model.AuditActions của backend). Mã lạ hiện nguyên mã. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  "user.lock": "Khoá tài khoản",
  "user.unlock": "Mở khoá tài khoản",
  "user.role_assign": "Gán vai trò hệ thống cho người dùng",
  "user.role_revoke": "Thu hồi vai trò hệ thống của người dùng",
  "system_role.create": "Tạo vai trò hệ thống",
  "system_role.update": "Cập nhật vai trò hệ thống",
  "system_role.delete": "Xoá vai trò hệ thống",
  "system_role.restore": "Khôi phục vai trò hệ thống",
  "system_role.permissions_change": "Đổi quyền của vai trò hệ thống",
  "permission.update": "Cập nhật quyền",
  "course.approve": "Duyệt khoá học",
  "course.reject": "Từ chối khoá học",
  "teacher_application.approve": "Duyệt hồ sơ giáo viên",
  "teacher_application.reject": "Từ chối hồ sơ giáo viên",
  "report.status_update": "Đổi trạng thái báo cáo vi phạm",
  "report.delete": "Xoá báo cáo vi phạm",
  "report.moderate": "Kiểm duyệt từ báo cáo",
  "order.refund": "Hoàn tiền đơn hàng",
  "order.late_refund": "Ghi nhận hoàn tiền muộn",
  "withdrawal.approve": "Duyệt yêu cầu rút tiền",
  "withdrawal.reject": "Từ chối yêu cầu rút tiền",
  "withdrawal.mark_completed": "Đánh dấu rút tiền hoàn tất",
  "setting.platform_fee_update": "Đổi % phí nền tảng",
  "notification.broadcast": "Gửi thông báo hàng loạt",
  // backend#142 (QA3-06): tổ chức, danh mục, voucher, vai trò tổ chức và cuộc thi do admin duyệt.
  "organization.create": "Tạo tổ chức",
  "organization.update": "Cập nhật tổ chức",
  "organization.delete": "Xoá tổ chức",
  "category.create": "Tạo danh mục",
  "category.update": "Cập nhật danh mục",
  "category.delete": "Xoá danh mục",
  "voucher.create": "Tạo voucher",
  "voucher.update": "Cập nhật voucher",
  "voucher.delete": "Xoá voucher",
  "voucher.restore": "Khôi phục voucher",
  "voucher.activate": "Kích hoạt voucher",
  "voucher.deactivate": "Vô hiệu hoá voucher",
  "org_role.create": "Tạo vai trò tổ chức",
  "org_role.update": "Cập nhật vai trò tổ chức",
  "org_role.delete": "Xoá vai trò tổ chức",
  "org_role.restore": "Khôi phục vai trò tổ chức",
  "org_role.permissions_change": "Thay đổi quyền của vai trò tổ chức",
  "user.org_role_assign": "Gán vai trò tổ chức cho người dùng",
  "user.org_role_revoke": "Thu hồi vai trò tổ chức của người dùng",
  "contest.approve": "Duyệt cuộc thi",
  "contest.reject": "Từ chối cuộc thi",
  "contest.cancel": "Huỷ cuộc thi",
  "contest.prizes_update": "Cập nhật giải thưởng cuộc thi",
  "contest.finalize": "Chốt kết quả cuộc thi",
  // QA4-A09: tag và xoá khoá học (admin) giờ cũng được ghi nhật ký.
  "tag.create": "Tạo tag",
  "tag.update": "Cập nhật tag",
  "tag.delete": "Xoá tag",
  "course.delete": "Xoá khoá học",
  // GD2 B2b: duyệt đơn xin nghỉ của giảng viên (ghi kèm tổ chức của lớp).
  "leave.approve": "Duyệt đơn xin nghỉ của giảng viên",
  "leave.reject": "Từ chối đơn xin nghỉ của giảng viên",
  // Khu tổ chức, phí nền tảng, chi nhánh/phòng, nhân sự, chấm công, cảnh báo học viên (kèm các mã đã khai báo trước ở backend).
  "platform_fee.assign": "Gán phí nền tảng cho đối tác",
  "platform_fee.unassign": "Gỡ phí nền tảng khỏi đối tác",
  "platform_fee.review_resolve": "Xử lý yêu cầu rà soát phí nền tảng",
  "organization.profile_update": "Cập nhật hồ sơ tổ chức",
  "organization.ownership_transfer_request": "Yêu cầu chuyển quyền sở hữu tổ chức",
  "organization.ownership_transfer_accept": "Chấp nhận chuyển quyền sở hữu tổ chức",
  "organization.ownership_transfer_cancel": "Huỷ yêu cầu chuyển quyền sở hữu tổ chức",
  "organization.ownership_transfer_decline": "Từ chối chuyển quyền sở hữu tổ chức",
  "org_member.assign": "Thêm thành viên vào tổ chức",
  "org_member.revoke": "Gỡ thành viên khỏi tổ chức",
  "org_invitation.create": "Gửi lời mời vào tổ chức",
  "org_invitation.revoke": "Thu hồi lời mời vào tổ chức",
  "org_invitation.accept": "Chấp nhận lời mời vào tổ chức",
  "org_invitation.decline": "Từ chối lời mời vào tổ chức",
  "org_branch.create": "Tạo chi nhánh",
  "org_branch.update": "Cập nhật chi nhánh",
  "org_branch.delete": "Xoá chi nhánh",
  "org_room.create": "Tạo phòng học",
  "org_room.update": "Cập nhật phòng học",
  "org_room.delete": "Xoá phòng học",
  "class.archive": "Lưu trữ lớp học",
  "course.org_review_approve": "Tổ chức duyệt khoá học",
  "course.org_review_reject": "Tổ chức từ chối khoá học",
  "staff.create": "Thêm nhân sự",
  "staff.update": "Cập nhật nhân sự",
  "staff.delete": "Xoá nhân sự",
  "contract.create": "Tạo hợp đồng",
  "contract.update": "Cập nhật hợp đồng",
  "contract.terminate": "Chấm dứt hợp đồng",
  "contract.delete": "Xoá hợp đồng",
  "timesheet.submit": "Gửi bảng chấm công",
  "timesheet.approve": "Duyệt bảng chấm công",
  "timesheet.reject": "Từ chối bảng chấm công",
  "student_alert_threshold.update": "Cập nhật ngưỡng cảnh báo học viên",
  "student_alert.recompute": "Tính lại cảnh báo học viên",
  // Thao tác lớp của tổ chức.
  "class.create": "Tạo lớp",
  "class.activate": "Kích hoạt lớp",
  "class.student_enroll": "Ghi danh học viên vào lớp",
  "class.teacher_assign": "Gán giảng viên cho lớp",
  "class.teacher_change": "Đổi vai giảng viên của lớp",
  "class.teacher_remove": "Gỡ giảng viên khỏi lớp",
  "class.student_remove": "Xoá học viên khỏi lớp",
};

export function auditActionLabel(code: string): string {
  return AUDIT_ACTION_LABEL[code] ?? code;
}
