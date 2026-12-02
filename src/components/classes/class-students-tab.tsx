"use client";

import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Search, UserMinus, UserPlus } from "lucide-react";
import { MessageUserButton } from "@/components/chat/message-user-button";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatVnDate } from "@/lib/vn-datetime";
import type { ClassStudentRow } from "@/services/class.service";

/** Tab "Học viên": ô tìm trong lớp, danh sách (tên, ngày ghi danh, Nhắn tin, Gỡ). Ghi danh mở bằng hộp thoại. */
export function ClassStudentsTab({
  query,
  students,
  canWrite,
  canEnroll,
  showMessageButton,
  onEnroll,
  onRemove,
}: {
  query: UseQueryResult<unknown>;
  students: ClassStudentRow[];
  /** Gỡ học viên. */
  canWrite: boolean;
  /** Ghi danh thêm: `canWrite` và lớp chưa kết thúc. */
  canEnroll: boolean;
  showMessageButton: boolean;
  onEnroll: () => void;
  onRemove: (student: ClassStudentRow) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const needle = keyword.trim().toLowerCase();
  const shown = needle ? students.filter((s) => s.name.toLowerCase().includes(needle)) : students;

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm học viên trong lớp"
              aria-label="Tìm học viên trong lớp"
              className="pl-9"
            />
          </div>
          {canEnroll && (
            <Button onClick={onEnroll}>
              <UserPlus className="mr-1 h-4 w-4" aria-hidden="true" />
              Ghi danh học viên
            </Button>
          )}
        </div>
        <QueryState
          hasData={query.data !== undefined}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          onRetry={() => query.refetch()}
          isEmpty={students.length === 0}
          emptyTitle="Chưa có học viên"
          emptyDescription="Lớp này chưa có học viên nào."
        >
          {shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Không có học viên nào khớp “{keyword.trim()}”.</p>
          ) : (
            <ul className="divide-y divide-border">
              {shown.map((s) => (
                <li key={s.student_id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{s.name}</span>
                    {s.enrolled_at && <span className="block text-xs text-muted-foreground">Ghi danh {formatVnDate(s.enrolled_at)}</span>}
                  </span>
                  {showMessageButton && <MessageUserButton userId={s.student_id} name={s.name} />}
                  {canWrite && (
                    <Button variant="destructiveGhost" size="sm" aria-label={`Gỡ học viên ${s.name}`} onClick={() => onRemove(s)}>
                      <UserMinus className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}
