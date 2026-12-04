"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/common/option-select";
import { useChildAssignments } from "@/hooks/queries/use-parent-dashboard";
import type { ChildAssignmentStatusFilter } from "@/services/parent-dashboard.service";
import { ChildAssignmentsTab } from "./child-assignments-tab";
import { ChildAssignmentDetail } from "./child-assignment-detail";

const FILTERS: { value: ChildAssignmentStatusFilter; label: string }[] = [
  { value: "", label: "Tất cả" },
  { value: "not_started", label: "Chưa nộp" },
  { value: "in_progress", label: "Đã nộp, chưa xong" },
  { value: "completed", label: "Hoàn thành" },
  { value: "overdue", label: "Quá hạn" },
];

/**
 * G8: tab "Bài tập" có lọc theo trạng thái (`?status=` của backend) và mở chi tiết từng bài. Bộ lọc "Tất cả" dùng
 * chung cache với tab Tổng quan. Ô thống kê luôn là bức tranh chung (backend không lọc `stats` theo status).
 */
export function ChildAssignmentsSection({ childId, canViewGrades }: { childId: string; canViewGrades: boolean }) {
  const [status, setStatus] = useState<ChildAssignmentStatusFilter>("");
  const [selectedId, setSelectedId] = useState("");
  const { data, isLoading, isError, error, refetch } = useChildAssignments(childId, 1, 20, status);

  if (selectedId) {
    return (
      <ChildAssignmentDetail
        childId={childId}
        assignmentId={selectedId}
        canViewGrades={canViewGrades}
        onBack={() => setSelectedId("")}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="child-assignment-filter" className="text-sm font-normal text-muted-foreground dark:text-gray-300">
          Lọc theo trạng thái
        </Label>
        <OptionSelect
          id="child-assignment-filter"
          value={status}
          onValueChange={(v) => setStatus(v as ChildAssignmentStatusFilter)}
          options={FILTERS}
          className="h-9 w-44"
        />
      </div>
      <ChildAssignmentsTab
        data={data}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        showStaleNotice={status !== ""}
        onSelect={setSelectedId}
        emptyText={status ? "Không có bài tập nào ở trạng thái này" : undefined}
      />
    </div>
  );
}
