"use client";

/** Bảng người tham gia (GET /contests/manage/:id/participants) — dùng chung giảng viên + admin. */

import { TableSkeleton } from "@/components/ui/page-skeletons";
import { useState } from "react";

import { QueryState } from "@/components/common/query-state";
import { useContestParticipants } from "@/hooks/queries/use-contest-manage";
import { formatVnDateTime } from "@/lib/contest-manage/format";
import { ATTEMPT_STATUS_LABEL } from "@/lib/contest-manage/labels";
import type { ContestPhase } from "@/types/contest";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function formatSeconds(seconds: number | null): string {
  if (seconds === null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m} phút ${s} giây`;
}

/**
 * QA4-A13: "Học viên đăng ký sau khi cuộc thi được công bố sẽ hiện ở đây." sai với cuộc thi đã kết thúc/huỷ.
 * Lời trống theo phase; không truyền phase thì giữ lời cũ.
 */
export function participantsEmptyCopy(phase?: ContestPhase): { title: string; description: string } {
  if (phase === "ENDED" || phase === "FINALIZED") {
    return { title: "Không có ai tham gia", description: "Cuộc thi đã kết thúc mà không có học viên nào tham gia." };
  }
  if (phase === "CANCELLED") {
    return { title: "Không có ai tham gia", description: "Cuộc thi đã huỷ, không có học viên nào tham gia." };
  }
  if (phase === "ACTIVE") {
    return { title: "Chưa có người tham gia", description: "Học viên vào thi sẽ hiện ở đây." };
  }
  return { title: "Chưa có người tham gia", description: "Học viên đăng ký sau khi cuộc thi được công bố sẽ hiện ở đây." };
}

export function ParticipantsTable({ contestId, phase }: { contestId: string; phase?: ContestPhase }) {
  const empty = participantsEmptyCopy(phase);
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useContestParticipants(contestId, page);
  const rows = data?.items ?? [];

  return (
    <QueryState
      hasData={data !== undefined}
      isLoading={isLoading}
      loadingFallback={<TableSkeleton rows={6} columns={4} />}
      isError={isError}
      error={error}
      onRetry={() => refetch()}
      isEmpty={!isLoading && rows.length === 0}
      emptyTitle={empty.title}
      emptyDescription={empty.description}
    >
      <div className="overflow-x-auto rounded-xl border dark:border-gray-800">
        <Table className="min-w-full text-sm" data-testid="participants-table">
          <TableHeader className="bg-muted/50">
            <TableRow className="border-0">
              <TableHead className="px-3 py-2 text-left">Hạng</TableHead>
              <TableHead className="px-3 py-2 text-left">Học viên</TableHead>
              <TableHead className="px-3 py-2 text-left">Trạng thái</TableHead>
              <TableHead className="px-3 py-2 text-left">Điểm</TableHead>
              <TableHead className="px-3 py-2 text-left">Thời gian làm</TableHead>
              <TableHead className="px-3 py-2 text-left">Nộp lúc</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {rows.map((row) => (
              <TableRow key={row.user_id} className="border-0">
                <TableCell className="px-3 py-2">{row.rank ?? "—"}</TableCell>
                <TableCell className="px-3 py-2 font-medium">{row.user_name}</TableCell>
                <TableCell className="px-3 py-2">{ATTEMPT_STATUS_LABEL[row.attempt_status] ?? row.attempt_status}</TableCell>
                <TableCell className="px-3 py-2">
                  {row.score === null ? "—" : `${row.score}${row.percentage === null ? "" : ` (${row.percentage}%)`}`}
                </TableCell>
                <TableCell className="px-3 py-2">{formatSeconds(row.time_spent_seconds)}</TableCell>
                <TableCell className="whitespace-nowrap px-3 py-2">{formatVnDateTime(row.submitted_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {data && data.total_pages > 1 && (
        <div className="flex items-center justify-between pt-2 text-sm text-muted-foreground">
          <span>
            Trang {page}/{data.total_pages} — {data.total_count} người
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Trước
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)}>
              Sau
            </Button>
          </div>
        </div>
      )}
    </QueryState>
  );
}
