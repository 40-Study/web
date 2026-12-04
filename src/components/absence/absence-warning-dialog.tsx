"use client";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import type { AbsenceStats } from "@/services/absence-request.service";

interface Props {
  stats: AbsenceStats | null;
  /** "em" khi học sinh tự gửi, "con" khi phụ huynh gửi. */
  subject: "em" | "con";
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Hộp xác nhận cảnh báo nghỉ nhiều: liệt kê câu cảnh báo backend trả, bấm "Vẫn gửi đơn" mới gửi. Không chặn hẳn. */
export function AbsenceWarningDialog({ stats, subject, pending, onConfirm, onCancel }: Props) {
  return (
    <ConfirmDialog
      open={!!stats}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title={subject === "em" ? "Em đang nghỉ khá nhiều" : "Con đang nghỉ khá nhiều"}
      description={
        <span className="block space-y-2">
          <span className="block">Tính cả buổi này:</span>
          <span className="block">
            {(stats?.warnings ?? []).map((w) => (
              <span key={w.code} className="block" data-testid="absence-warning">
                • {w.message}
              </span>
            ))}
          </span>
          <span className="block">Giảng viên sẽ thấy các con số này khi duyệt đơn. Vẫn gửi đơn?</span>
        </span>
      }
      confirmLabel="Vẫn gửi đơn"
      cancelLabel="Xem lại"
      pending={pending}
      onConfirm={onConfirm}
    />
  );
}

/** Một dòng tóm tắt thống kê vắng (dùng trên đơn của giảng viên). */
export function absenceStatsSummary(stats: AbsenceStats): string {
  const pct = Math.round(stats.class_absence_rate * 100);
  const [y, m] = stats.month.split("-");
  return `Tháng ${m}/${y}: ${stats.month_absences} buổi vắng · Lớp: ${stats.class_absences}/${stats.class_sessions} buổi (${pct}%) · Liên tiếp: ${stats.consecutive_absences}`;
}
