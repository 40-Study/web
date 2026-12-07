import { describe, expect, it } from "vitest";
import { AUDIT_ACTION_LABEL, auditActionLabel } from "./audit-log.service";

/**
 * Bản chép của `model.AuditActions` (backend/internal/model/audit_log.go) — SSOT mã hành động.
 * Thêm mã ở backend mà quên nhãn ở web thì admin thấy mã thô (smoke 2: `report.moderate`, N4i).
 * Khi backend thêm/bỏ mã, cập nhật danh sách này cùng nhãn tương ứng.
 */
const BACKEND_AUDIT_ACTIONS = [
  "user.lock",
  "user.unlock",
  "user.role_assign",
  "user.role_revoke",
  "system_role.create",
  "system_role.update",
  "system_role.delete",
  "system_role.restore",
  "system_role.permissions_change",
  "permission.update",
  "course.approve",
  "course.reject",
  "teacher_application.approve",
  "teacher_application.reject",
  "report.status_update",
  "report.delete",
  "report.moderate",
  "order.refund",
  "order.late_refund",
  "withdrawal.approve",
  "withdrawal.reject",
  "withdrawal.mark_completed",
  "setting.platform_fee_update",
  "notification.broadcast",
  // backend#142 (QA3-06)
  "organization.create",
  "organization.update",
  "organization.delete",
  "category.create",
  "category.update",
  "category.delete",
  "voucher.create",
  "voucher.update",
  "voucher.delete",
  "voucher.restore",
  "voucher.activate",
  "voucher.deactivate",
  "org_role.create",
  "org_role.update",
  "org_role.delete",
  "org_role.restore",
  "org_role.permissions_change",
  "user.org_role_assign",
  "user.org_role_revoke",
  "contest.approve",
  "contest.reject",
  "contest.cancel",
  "contest.prizes_update",
  "contest.finalize",
  // QA4-A09
  "tag.create",
  "tag.update",
  "tag.delete",
  "course.delete",
  // GD2 B2b
  "leave.approve",
  "leave.reject",
  // Khu tổ chức, phí nền tảng, nhân sự, chấm công, cảnh báo (gồm mã đã khai báo trước ở backend)
  "platform_fee.assign",
  "platform_fee.unassign",
  "platform_fee.review_resolve",
  "organization.profile_update",
  "organization.ownership_transfer_request",
  "organization.ownership_transfer_accept",
  "organization.ownership_transfer_cancel",
  "organization.ownership_transfer_decline",
  "org_member.assign",
  "org_member.revoke",
  "org_invitation.create",
  "org_invitation.revoke",
  "org_invitation.accept",
  "org_invitation.decline",
  "org_branch.create",
  "org_branch.update",
  "org_branch.delete",
  "org_room.create",
  "org_room.update",
  "org_room.delete",
  "class.archive",
  "course.org_review_approve",
  "course.org_review_reject",
  "staff.create",
  "staff.update",
  "staff.delete",
  "contract.create",
  "contract.update",
  "contract.terminate",
  "contract.delete",
  "timesheet.submit",
  "timesheet.approve",
  "timesheet.reject",
  "student_alert_threshold.update",
  "student_alert.recompute",
  // Thao tác lớp của tổ chức
  "class.create",
  "class.activate",
  "class.student_enroll",
  "class.teacher_assign",
  "class.teacher_change",
  "class.teacher_remove",
  "class.student_remove",
];

describe("nhãn tiếng Việt cho mã hành động nhật ký", () => {
  it.each(BACKEND_AUDIT_ACTIONS)("%s có nhãn (không hiện mã thô)", (code) => {
    expect(auditActionLabel(code)).not.toBe(code);
    expect(auditActionLabel(code).trim()).not.toBe("");
  });

  it("report.moderate -> Kiểm duyệt từ báo cáo", () => {
    expect(auditActionLabel("report.moderate")).toBe("Kiểm duyệt từ báo cáo");
  });

  it("không có nhãn thừa cho mã backend không còn", () => {
    expect(Object.keys(AUDIT_ACTION_LABEL).sort()).toEqual([...BACKEND_AUDIT_ACTIONS].sort());
  });

  it("mã lạ hiện nguyên mã", () => {
    expect(auditActionLabel("future.action")).toBe("future.action");
  });
});
