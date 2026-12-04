import { AlertTriangle } from "lucide-react";
import type { OrgScheduleConflict } from "@/services/org-facility.service";

/** "05/03" từ "YYYY-MM-DD" (không đi qua Date để không lệch múi giờ). */
function shortDate(date: string): string {
  const [, m, d] = date.split("-");
  return d && m ? `${d}/${m}` : date;
}

const clock = (t: string) => t.slice(0, 5);

/** Danh sách xung đột trong khoảng đang xem: cùng giảng viên hoặc cùng phòng có hai buổi chồng giờ. Chỉ là cảnh báo. */
export function OrgScheduleConflictsPanel({ conflicts }: { conflicts: OrgScheduleConflict[] }) {
  if (conflicts.length === 0) return null;
  return (
    <section role="alert" aria-label="Xung đột lịch" className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        {conflicts.length} xung đột lịch trong khoảng đang xem
      </h3>
      <ul className="mt-2 space-y-1 text-sm text-amber-900 dark:text-amber-100">
        {conflicts.map((c, i) => (
          <li key={`${c.type}-${c.resource_id}-${c.sessions[0].session_id}-${c.sessions[1].session_id}-${i}`}>
            <strong>{c.type === "room" ? "Phòng" : "Giảng viên"} {c.resource_name}</strong> ({shortDate(c.date)}):{" "}
            {c.sessions.map((s) => `${s.class_name} ${clock(s.start_time)}–${clock(s.end_time)}`).join(" trùng ")}
          </li>
        ))}
      </ul>
    </section>
  );
}

