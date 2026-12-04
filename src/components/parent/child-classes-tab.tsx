"use client";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import { ChevronRight, Loader2 } from "lucide-react";
import { useChildClasses } from "@/hooks/queries/use-parent-dashboard";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ChildSectionError } from "./child-section-error";
import { ChildPermissionDeniedNote, isChildPermissionDenied } from "./child-permission-denied-note";
import { ChildClassDetail } from "./child-class-detail";
import { CLASS_STATUS_LABEL } from "./child-analytics-format";

/**
 * G8: tab "Lớp học" — danh sách lớp con đang/đã học (GET /parent/children/:id/classes), bấm một lớp để mở chi tiết.
 * Chi tiết hiện ngay trong tab (không thêm route mới ngoài phạm vi lane).
 */
export function ChildClassesTab({
  childId,
  canViewGrades,
  canViewAttendance,
}: {
  childId: string;
  canViewGrades: boolean;
  canViewAttendance: boolean;
}) {
  const [selectedClassId, setSelectedClassId] = useState("");
  const { data, isLoading, isError, error, refetch } = useChildClasses(childId);

  if (selectedClassId) {
    return (
      <ChildClassDetail
        childId={childId}
        classId={selectedClassId}
        canViewGrades={canViewGrades}
        canViewAttendance={canViewAttendance}
        onBack={() => setSelectedClassId("")}
      />
    );
  }
  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
      </div>
    );
  }
  if (isChildPermissionDenied(error)) return <ChildPermissionDeniedNote permission="progress" />;
  if (isError && !data) return <ChildSectionError label="danh sách lớp học" onRetry={() => refetch()} />;
  const items = data?.items ?? [];
  if (items.length === 0) {
    return (
      <>
        {isError && <StaleDataNotice resourceLabel="danh sách lớp học" onRetry={() => refetch()} />}
        <p className="py-8 text-center text-muted-foreground dark:text-gray-400">Con chưa tham gia lớp học nào.</p>
      </>
    );
  }

  return (
    <>
    {isError && <StaleDataNotice resourceLabel="danh sách lớp học" onRetry={() => refetch()} />}
    <ul className="space-y-2" data-testid="child-class-list">
      {items.map((c) => (
        <li key={c.id}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setSelectedClassId(c.id)}
            className="h-auto w-full justify-between gap-3 whitespace-normal rounded-lg border p-3 text-left text-base font-normal hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900"
          >
            <div className="min-w-0">
              <p className="font-medium text-foreground dark:text-gray-100">{c.name}</p>
              <p className="text-sm text-muted-foreground dark:text-gray-400">
                {[c.teacher_name ? `GV ${c.teacher_name}` : null, c.schedule_summary || null, CLASS_STATUS_LABEL[c.status] ?? c.status]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
    </>
  );
}
