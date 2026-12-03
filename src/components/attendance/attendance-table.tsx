"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AttendanceStatus } from "@/services/session.service";
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_META,
  statusToggleClass,
} from "./attendance-status-badge";
import type { AttendanceRow } from "./use-attendance-draft";

/** hh:mm từ ISO timestamp; rỗng nếu không có */
function formatTime(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

export function AttendanceTable({
  rows,
  onStatusChange,
  onNoteChange,
  disabled,
}: {
  rows: AttendanceRow[];
  onStatusChange: (studentId: string, status: AttendanceStatus) => void;
  onNoteChange: (studentId: string, note: string) => void;
  disabled?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
        Lớp này chưa có học viên nào.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Học viên</th>
            <th className="px-4 py-3 font-medium">Trạng thái</th>
            <th className="px-4 py-3 font-medium">Check-in</th>
            <th className="px-4 py-3 font-medium">Ghi chú</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.studentId} className="hover:bg-muted/50">
              <td className="px-4 py-3">
                <p className="font-medium text-foreground">{row.name}</p>
              </td>

              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {ATTENDANCE_STATUSES.map((status) => {
                    const meta = ATTENDANCE_STATUS_META[status];
                    const active = row.status === status;
                    return (
                      <Button
                        key={status}
                        type="button"
                        variant="outline"
                        disabled={disabled}
                        onClick={() => onStatusChange(row.studentId, status)}
                        aria-pressed={active}
                        className={statusToggleClass(status, active, "py-1")}
                      >
                        {meta.label}
                      </Button>
                    );
                  })}
                </div>
              </td>

              <td className="px-4 py-3 text-xs text-muted-foreground">
                {row.checkInTime ? (
                  <span>
                    {formatTime(row.checkInTime)}
                    {row.lateMinutes ? (
                      <span className="ml-1 text-amber-600 dark:text-amber-400">
                        (trễ {row.lateMinutes}′)
                      </span>
                    ) : null}
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>

              <td className="px-4 py-3">
                <Input
                  type="text"
                  value={row.note ?? ""}
                  disabled={disabled}
                  onChange={(e) => onNoteChange(row.studentId, e.target.value)}
                  placeholder="Ghi chú…"
                  aria-label={`Ghi chú cho ${row.name}`}
                  className="h-auto px-2.5 py-1.5 text-sm"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
