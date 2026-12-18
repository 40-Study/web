"use client";

/**
 * Tab "Bài nộp" và "Chưa nộp" của chi tiết bài (GET /assignments/:id/roster). Bài nộp: lọc theo trạng thái chấm, chọn
 * nhiều để chốt điểm (luôn xem trước). Chưa nộp: chọn nhiều để nhắc nộp (cooldown 24 giờ / học viên) hoặc cho 0 điểm khi
 * đã hết cửa sổ nộp; điểm 0 tự động hoàn tác được tới khi chốt. Tên học viên mở hồ sơ học viên.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OptionSelect, type OptionSelectItem } from "@/components/common/option-select";
import { PaginationControls } from "@/components/common/pagination-controls";
import { getErrorMessage } from "@/lib/error-messages";
import { formatScoreOutOf } from "@/lib/format-score-vi";
import { submissionVerdictLabel } from "@/lib/live-submission-verdict";
import { useAssignmentRoster, useUndoZeroGrades } from "@/hooks/queries/use-assignment-manage";
import type { RosterRow, RosterStateFilter, TeacherAssignmentRef } from "@/services/assignment-manage.service";
import { ActionStatus, FinalizeDialog, RemindAction, ZeroGradesAction, summarizeSkips } from "../assignment-actions";
import {
  ROSTER_STATE_LABEL,
  formatMachineScore,
  formatShortDateTime,
  quickGradeHref,
  studentHref,
  submissionWindowClosed,
} from "../assignment-manage-format";
import type { AssignmentResponseDTO } from "@/services/assignment.service";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

const ROSTER_PAGE_SIZE = 50;

function useSelection(rows: RosterRow[]) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const ids = rows.map((r) => r.student_id);
  const visibleSelected = ids.filter((id) => selected.has(id));
  const allChecked = ids.length > 0 && visibleSelected.length === ids.length;
  return {
    selectedIds: visibleSelected,
    allChecked,
    someChecked: visibleSelected.length > 0 && !allChecked,
    toggle: (id: string, on: boolean) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    toggleAll: (on: boolean) => setSelected(on ? new Set(ids) : new Set()),
    clear: () => setSelected(new Set()),
  };
}

function StudentLink({ row }: { row: RosterRow }) {
  return (
    <Link href={studentHref(row.student_id)} className="font-medium hover:underline">
      {row.student_name}
    </Link>
  );
}

function RosterState({ isLoading, error, empty, emptyText }: { isLoading: boolean; error: unknown; empty: boolean; emptyText: string }) {
  if (isLoading) return <SectionSkeleton kind="table" label="Đang tải danh sách" />;
  if (error)
    return (
      <p role="alert" className="py-8 text-center text-sm text-muted-foreground">
        {getErrorMessage(error, "Không tải được danh sách học viên")}
      </p>
    );
  if (empty) return <p className="py-8 text-center text-sm text-muted-foreground">{emptyText}</p>;
  return null;
}

// ─── Bài nộp ───────────────────────────────────────────────────────────────

const SUBMITTED_FILTERS: OptionSelectItem[] = [
  { value: "submitted", label: "Tất cả bài đã nộp" },
  { value: "awaiting_finalization", label: "Chờ chốt" },
  { value: "needs_manual_grading", label: "Cần chấm tay" },
  { value: "finalized", label: "Đã chốt" },
  { value: "judging", label: "Đang chấm" },
  { value: "stuck", label: "Treo / lỗi chấm" },
];

export function SubmissionsTab({ assignment }: { assignment: TeacherAssignmentRef }) {
  const [state, setState] = useState<RosterStateFilter>("submitted");
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useAssignmentRoster(assignment.id, state, page);
  const rows = useMemo(() => data?.items ?? [], [data]);
  const selection = useSelection(rows);
  const [finalizeIds, setFinalizeIds] = useState<string[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const counts = data?.counts ?? {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-56">
          <Label htmlFor="roster-submitted-filter" className="mb-2 block">
            Lọc trạng thái chấm
          </Label>
          <OptionSelect
            id="roster-submitted-filter"
            value={state}
            options={SUBMITTED_FILTERS.map((o) => ({
              ...o,
              label: counts[o.value] !== undefined ? `${o.label} (${counts[o.value]})` : o.label,
            }))}
            onValueChange={(v) => {
              setState(v as RosterStateFilter);
              setPage(1);
              selection.clear();
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selection.selectedIds.length > 0 && (
            <>
              <span className="text-sm text-muted-foreground">Đã chọn {selection.selectedIds.length}</span>
              <Button size="sm" onClick={() => setFinalizeIds(selection.selectedIds)}>
                Chốt điểm đã chọn
              </Button>
            </>
          )}
          <Button size="sm" variant="outline" onClick={() => setFinalizeIds([])}>
            Chốt hàng loạt
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <Link href={quickGradeHref(assignment.id)}>Chấm nhanh</Link>
          </Button>
        </div>
      </div>
      <ActionStatus message={status} />

      <RosterState isLoading={isLoading} error={error} empty={rows.length === 0} emptyText="Không có bài nộp nào ở trạng thái này." />
      {!isLoading && !error && rows.length > 0 && (
        <div className="overflow-x-auto">
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Chọn tất cả bài nộp đang hiện"
                    checked={selection.allChecked ? true : selection.someChecked ? "indeterminate" : false}
                    onCheckedChange={(v) => selection.toggleAll(v === true)}
                  />
                </TableHead>
                <TableHead>Học viên</TableHead>
                <TableHead>Nộp lúc</TableHead>
                <TableHead>Kết quả</TableHead>
                <TableHead className="text-right">Máy chấm (thang 10)</TableHead>
                <TableHead>Điểm sổ</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const sub = row.latest_submission;
                return (
                  <TableRow key={row.student_id}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Chọn ${row.student_name}`}
                        checked={selection.selectedIds.includes(row.student_id)}
                        onCheckedChange={(v) => selection.toggle(row.student_id, v === true)}
                      />
                    </TableCell>
                    <TableCell>
                      <StudentLink row={row} />
                    </TableCell>
                    <TableCell className="text-sm">
                      {sub ? formatShortDateTime(sub.submitted_at) : "—"}
                      {(row.attempts > 1 || sub?.is_late) && (
                        <span className="block text-xs text-muted-foreground">
                          {[row.attempts > 1 && `lần ${row.attempts}`, sub?.is_late && "nộp muộn"].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {sub ? submissionVerdictLabel(sub.verdict) : "—"}
                      {sub && sub.total_test_cases > 0 && (
                        <span className="ml-1 text-muted-foreground tabular-nums">
                          {sub.test_cases_passed}/{sub.total_test_cases}
                        </span>
                      )}
                      {sub?.regrading && <span className="block text-xs text-muted-foreground">đang chấm lại</span>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{sub ? formatMachineScore(sub.score) : "—"}</TableCell>
                    <TableCell className="text-sm">
                      {row.grade ? (
                        <>
                          {formatScoreOutOf(row.grade.score, row.grade.max_score)}
                          <span className="ml-1 text-muted-foreground">{row.grade.is_final ? "đã chốt" : "chưa chốt"}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">{ROSTER_STATE_LABEL[row.state] ?? row.state}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" asChild>
                        <Link href={`${quickGradeHref(assignment.id)}?student=${row.student_id}`} aria-label={`Chấm bài của ${row.student_name}`}>
                          Chấm
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {data && <PaginationControls page={page} totalCount={data.total} pageSize={ROSTER_PAGE_SIZE} onPageChange={setPage} />}

      {finalizeIds && (
        <FinalizeDialog
          open
          onOpenChange={(open) => !open && setFinalizeIds(null)}
          assignmentId={assignment.id}
          assignmentTitle={assignment.title}
          kind={assignment.kind}
          studentIds={finalizeIds.length > 0 ? finalizeIds : undefined}
          onDone={(message) => {
            setStatus(message);
            selection.clear();
          }}
        />
      )}
    </div>
  );
}

// ─── Chưa nộp ──────────────────────────────────────────────────────────────

function remindNote(row: RosterRow, now = new Date()): string {
  const canAt = row.can_remind_at && new Date(row.can_remind_at).getTime() > now.getTime() ? row.can_remind_at : null;
  if (canAt) return `Đã nhắc ${formatShortDateTime(row.last_reminded_at)} · nhắc lại được từ ${formatShortDateTime(canAt)}`;
  if (row.last_reminded_at) return `Đã nhắc ${formatShortDateTime(row.last_reminded_at)}`;
  return "Chưa nhắc";
}

function extensionNote(row: RosterRow): string | null {
  const ext = row.extension;
  if (!ext) return null;
  if (ext.status === "pending") return `Đang xin gia hạn đến ${formatShortDateTime(ext.requested_until)} (chờ duyệt)`;
  if (ext.active_until) return `Gia hạn riêng đến ${formatShortDateTime(ext.active_until)}`;
  if (ext.status === "rejected") return "Gia hạn bị từ chối";
  return null;
}

function UndoZeroButton({ assignmentId, row }: { assignmentId: string; row: RosterRow }) {
  const undo = useUndoZeroGrades();
  return (
    <Button
      size="sm"
      variant="link"
      className="h-auto p-0"
      aria-label={`Hoàn tác điểm 0 của ${row.student_name}`}
      disabled={undo.isPending}
      onClick={() =>
        undo.mutate(
          { assignmentId, studentIds: [row.student_id] },
          {
            onSuccess: (r) =>
              r.affected.length > 0
                ? toast.success(`Đã hoàn tác điểm 0 của ${row.student_name}.`)
                : toast.info(
                    r.skipped.length > 0
                      ? `Không hoàn tác được: ${summarizeSkips(r.skipped)}.`
                      : "Không có điểm 0 tự động nào để hoàn tác (có thể đã chốt)."
                  ),
            onError: (e) => toast.error(getErrorMessage(e, "Không hoàn tác được điểm 0")),
          }
        )
      }
    >
      Hoàn tác
    </Button>
  );
}

export function MissingTab({ assignment, detail }: { assignment: TeacherAssignmentRef; detail?: AssignmentResponseDTO | null }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useAssignmentRoster(assignment.id, "not_submitted", page);
  const rows = useMemo(() => data?.items ?? [], [data]);
  const selection = useSelection(rows);
  const windowClosed = submissionWindowClosed(assignment, detail);
  const published = assignment.status !== "draft" && assignment.status !== "scheduled";
  const chosen = selection.selectedIds;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {data ? `${data.total} học viên chưa nộp` : ""}
          {chosen.length > 0 ? ` · đã chọn ${chosen.length}` : ""}
        </p>
        {published && rows.length > 0 && (
          <div className="flex flex-wrap items-start gap-2">
            <RemindAction
              assignmentId={assignment.id}
              studentIds={chosen.length > 0 ? chosen : undefined}
              label={chosen.length > 0 ? `Nhắc nộp (${chosen.length})` : "Nhắc tất cả"}
              variant="default"
            />
            {windowClosed && (
              <ZeroGradesAction
                assignmentId={assignment.id}
                assignmentTitle={assignment.title}
                studentIds={chosen.length > 0 ? chosen : undefined}
                count={chosen.length > 0 ? chosen.length : undefined}
                label={chosen.length > 0 ? `Cho 0 điểm (${chosen.length})` : "Cho 0 điểm tất cả"}
              />
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Nhắc nộp gửi thông báo trong app cho học viên (không gửi phụ huynh); mỗi học viên được nhắc tối đa 1 lần mỗi 24 giờ.
        {!windowClosed &&
          published &&
          (detail?.allow_late_submission && !(detail.max_late_days > 0)
            ? " Bài cho nộp muộn không giới hạn ngày nên chỉ cho 0 điểm được sau khi đóng nhận bài (tab Cài đặt)."
            : " Cho 0 điểm dùng được khi bài đã hết nhận bài (kể cả thời gian ân hạn / nộp muộn).")}
      </p>

      <RosterState isLoading={isLoading} error={error} empty={rows.length === 0} emptyText="Mọi học viên đã nộp bài." />
      {!isLoading && !error && rows.length > 0 && (
        <ul className="divide-y" aria-label="Học viên chưa nộp">
          <li className="flex items-center gap-3 py-2">
            <Checkbox
              id="missing-select-all"
              checked={selection.allChecked ? true : selection.someChecked ? "indeterminate" : false}
              onCheckedChange={(v) => selection.toggleAll(v === true)}
            />
            <Label htmlFor="missing-select-all" className="font-normal">
              Chọn tất cả ({rows.length})
            </Label>
          </li>
          {rows.map((row) => {
            const ext = extensionNote(row);
            return (
              <li key={row.student_id} className="flex items-start gap-3 py-3">
                <Checkbox
                  className="mt-1"
                  aria-label={`Chọn ${row.student_name}`}
                  checked={chosen.includes(row.student_id)}
                  onCheckedChange={(v) => selection.toggle(row.student_id, v === true)}
                />
                <div className="min-w-0 flex-1">
                  <StudentLink row={row} />
                  <p className="text-sm text-muted-foreground">
                    {[remindNote(row), ext].filter(Boolean).join(" · ")}
                  </p>
                  {row.grade && (
                    <p className="text-sm">
                      Điểm {formatScoreOutOf(row.grade.score, row.grade.max_score)}
                      {row.grade.auto_zero && !row.grade.is_final && (
                        <>
                          <span className="text-muted-foreground"> (cho 0 điểm tự động, chưa chốt) · </span>
                          <UndoZeroButton assignmentId={assignment.id} row={row} />
                        </>
                      )}
                      {row.grade.is_final && <span className="text-muted-foreground"> · đã chốt</span>}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data && <PaginationControls page={page} totalCount={data.total} pageSize={ROSTER_PAGE_SIZE} onPageChange={setPage} />}
    </div>
  );
}
