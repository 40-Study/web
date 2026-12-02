"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { UserMinus, UserPlus } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ClassTeacherRow } from "@/services/class.service";

/** Tab "Giảng viên": danh sách giảng viên của lớp; gán giảng viên mở bằng hộp thoại (chỉ khi `canAssign`). */
export function ClassTeachersTab({
  query,
  teachers,
  canAssign,
  onAssign,
  onRemove,
}: {
  query: UseQueryResult<unknown>;
  teachers: ClassTeacherRow[];
  canAssign: boolean;
  onAssign: () => void;
  onRemove: (teacher: ClassTeacherRow) => void;
}) {
  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        {canAssign && (
          <div className="flex justify-end">
            <Button onClick={onAssign}>
              <UserPlus className="mr-1 h-4 w-4" aria-hidden="true" />
              Gán giảng viên
            </Button>
          </div>
        )}
        <QueryState
          hasData={query.data !== undefined}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          onRetry={() => query.refetch()}
          isEmpty={teachers.length === 0}
          emptyTitle="Chưa có giảng viên"
          emptyDescription="Lớp này chưa được gán giảng viên nào."
        >
          <ul className="divide-y divide-border">
            {teachers.map((t) => (
              <li key={t.teacher_id} className="flex items-center justify-between gap-2 py-2">
                <span className="truncate text-sm font-medium">{t.name}</span>
                <span className="flex items-center gap-2">
                  <Badge variant="outline">{t.role === "assistant" ? "Trợ giảng" : "Giảng viên chính"}</Badge>
                  {canAssign && (
                    <Button variant="destructiveGhost" size="sm" aria-label={`Gỡ giảng viên ${t.name}`} onClick={() => onRemove(t)}>
                      <UserMinus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </QueryState>
      </CardContent>
    </Card>
  );
}
