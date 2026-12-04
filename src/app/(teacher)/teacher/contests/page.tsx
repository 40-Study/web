"use client";

/**
 * /teacher/contests — cuộc thi do giảng viên tạo (GET /contests/manage).
 * Sửa/xoá/gửi duyệt chỉ ở bản nháp hoặc bị từ chối. KHÔNG có nút chốt kết quả: ĐÍNH CHÍNH 28/09,
 * chỉ quản trị viên chốt.
 */

import { useState } from "react";
import Link from "next/link";
import { Plus, Trophy } from "lucide-react";

import { QueryState } from "@/components/common/query-state";
import { ContestRowActions } from "@/components/contest-manage/teacher-row-actions";
import { PendingPastStartBadge } from "@/components/contest-manage/pending-past-start-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMyManagedContests } from "@/hooks/queries/use-contest-manage";
import { formatVnDateTime } from "@/lib/contest-manage/format";
import { CONTEST_STATUS_LABEL, phaseLabel, phaseVariant } from "@/lib/contest-manage/labels";
import { isContestStatus } from "@/lib/contest-manage/labels";
import { CONTEST_STATUSES, type ContestStatus } from "@/types/contest";

/** Radix SelectItem không nhận value rỗng: "tất cả trạng thái" dùng giá trị này, state vẫn là "". */
const ALL_STATUSES = "__all__";

export default function TeacherContestsPage() {
  const [status, setStatus] = useState<ContestStatus | "">("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useMyManagedContests({
    status: status || undefined,
    page,
    limit: 12,
  });
  const contests = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Trophy className="h-6 w-6 shrink-0 text-primary-600 dark:text-primary-400" />
            Cuộc thi của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tạo cuộc thi trắc nghiệm hoặc lập trình, gửi quản trị viên duyệt. Kết quả do quản trị viên chốt sau khi cuộc thi kết thúc.
          </p>
        </div>
        <Button asChild>
          <Link href="/teacher/contests/create" data-testid="create-contest-link">
            <Plus className="mr-1 h-4 w-4" />
            Tạo cuộc thi
          </Link>
        </Button>
      </div>

      <Select
        value={status || ALL_STATUSES}
        onValueChange={(next) => {
          setStatus(isContestStatus(next) ? next : "");
          setPage(1);
        }}
      >
        <SelectTrigger aria-label="Lọc theo trạng thái" className="w-full sm:w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_STATUSES}>Tất cả trạng thái</SelectItem>
          {CONTEST_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {CONTEST_STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={!isLoading && contests.length === 0}
        emptyTitle="Chưa có cuộc thi nào"
        emptyDescription="Bấm “Tạo cuộc thi” để bắt đầu."
      >
        <ul className="space-y-3" data-testid="teacher-contest-list">
          {contests.map((c) => (
            <li
              key={c.id}
              data-testid={`teacher-contest-${c.id}`}
              className="rounded-xl border bg-card p-4 dark:border-gray-800"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/teacher/contests/${c.id}`} className="break-words font-semibold hover:underline">
                      {c.title}
                    </Link>
                    <Badge variant={phaseVariant(c.phase)}>{phaseLabel(c.phase)}</Badge>
                    <PendingPastStartBadge contest={c} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatVnDateTime(c.start_time)} → {formatVnDateTime(c.end_time)} · {c.duration_minutes} phút ·{" "}
                    {c.participant_count} người tham gia
                  </p>
                  {c.status === "REJECTED" && c.reject_reason && (
                    <p className="text-sm text-red-600 dark:text-red-400" data-testid="reject-reason">
                      Lý do từ chối: {c.reject_reason}
                    </p>
                  )}
                  {c.status === "CANCELLED" && c.cancel_reason && (
                    <p className="text-sm text-muted-foreground">Lý do huỷ: {c.cancel_reason}</p>
                  )}
                </div>
                <ContestRowActions contest={c} />
              </div>
            </li>
          ))}
        </ul>
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Trang {page}/{data.total_pages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Sau
              </Button>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
