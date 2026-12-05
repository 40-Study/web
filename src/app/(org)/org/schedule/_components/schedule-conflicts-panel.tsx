"use client";

import { AlertTriangle } from "lucide-react";
import type { OrgScheduleEntry } from "@/services/org-branch.service";
import { roomText, sessionRefText, unknownSessionText } from "../_lib/schedule-labels";

interface ScheduleConflictsPanelProps {
  /** Buổi đang hiện có trùng lịch. */
  conflicted: OrgScheduleEntry[];
  /** Mọi buổi đã biết (để đổi id buổi trùng thành tên lớp, giờ). */
  known: ReadonlyMap<string, OrgScheduleEntry>;
  /** Tên giảng viên theo id. */
  teacherNames: ReadonlyMap<string, string>;
  /** Buổi đang hiện trong danh sách (có neo #session-… để nhảy tới). */
  visibleIds: ReadonlySet<string>;
}

function SessionRef({ id, known, visibleIds }: { id: string; known: ReadonlyMap<string, OrgScheduleEntry>; visibleIds: ReadonlySet<string> }) {
  const entry = known.get(id);
  if (!entry) return <>{unknownSessionText(id)}</>;
  if (!visibleIds.has(id)) return <>{sessionRefText(entry)}</>;
  return (
    <a href={`#session-${id}`} className="font-medium text-primary-600 underline-offset-2 hover:underline dark:text-primary-400">
      {sessionRefText(entry)}
    </a>
  );
}

function joinRefs(ids: string[], known: ReadonlyMap<string, OrgScheduleEntry>, visibleIds: ReadonlySet<string>) {
  return ids.map((id, i) => (
    <span key={id}>
      {i > 0 && "; "}
      <SessionRef id={id} known={known} visibleIds={visibleIds} />
    </span>
  ));
}

/**
 * Bảng trùng lịch của khoảng đang xem: mỗi buổi có trùng một dòng, nói rõ trùng phòng với buổi nào và giảng viên nào trùng
 * với buổi nào. Buổi ở tổ chức khác / lớp cá nhân chỉ hiện "trùng lịch ở nơi khác" (backend chỉ trả id, không lộ chi tiết).
 */
export function ScheduleConflictsPanel({ conflicted, known, teacherNames, visibleIds }: ScheduleConflictsPanelProps) {
  if (conflicted.length === 0) return null;
  return (
    <section aria-labelledby="schedule-conflicts-heading" className="space-y-2 border-l-4 border-amber-500 pl-4">
      <h3 id="schedule-conflicts-heading" className="flex items-center gap-2 font-medium text-foreground">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        Trùng lịch ({conflicted.length} buổi)
      </h3>
      <ul className="space-y-2 text-sm">
        {conflicted.map((entry) => (
          <li key={entry.session_id}>
            <p className="font-medium text-foreground">
              <SessionRef id={entry.session_id} known={known} visibleIds={visibleIds} />
            </p>
            <ul className="mt-0.5 space-y-0.5 text-muted-foreground">
              {entry.conflicts.room.length > 0 && (
                <li>
                  Trùng phòng {roomText(entry.room)} với: {joinRefs(entry.conflicts.room, known, visibleIds)}
                </li>
              )}
              {entry.conflicts.teacher
                .filter((t) => t.session_ids.length > 0 || t.other_org_session_ids.length > 0)
                .map((t) => (
                  <li key={t.teacher_id}>
                    Giảng viên {teacherNames.get(t.teacher_id) || "của lớp"} trùng với:{" "}
                    {joinRefs(t.session_ids, known, visibleIds)}
                    {t.other_org_session_ids.length > 0 && (
                      <>
                        {t.session_ids.length > 0 && "; "}
                        trùng lịch ở nơi khác
                        {t.other_org_session_ids.length > 1 ? ` (${t.other_org_session_ids.length} buổi)` : ""}
                      </>
                    )}
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
