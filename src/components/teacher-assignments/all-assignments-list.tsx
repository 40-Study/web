"use client";

/**
 * A2 "Tất cả bài tập" — cách xem Danh sách: mọi bài người gọi quản lý (hoặc của tổ chức khi scope=org), lọc theo lớp,
 * trạng thái, loại, khoảng hạn, tên; sắp xếp; phân trang. Bộ lọc đổi thẳng tham số của GET /teacher/assignments.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OptionSelect, type OptionSelectItem } from "@/components/common/option-select";
import { PaginationControls } from "@/components/common/pagination-controls";
import { getErrorMessage } from "@/lib/error-messages";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { useTeacherAssignmentList } from "@/hooks/queries/use-assignment-manage";
import type {
  AssignmentKind,
  AssignmentListSort,
  AssignmentListStatusFilter,
  ManageScope,
  TeacherAssignmentListParams,
} from "@/services/assignment-manage.service";
import {
  KIND_LABEL,
  STATUS_LABEL,
  assignmentHref,
  canWriteAssignment,
  formatShortDateTime,
  quickGradeHref,
  timeLeftLabel,
  vnTodayRange,
  zeroGradeVisible,
} from "./assignment-manage-format";
import { ZeroGradesAction } from "./assignment-actions";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

export const LIST_PAGE_SIZE = 20;

const STATUS_OPTIONS: OptionSelectItem[] = [
  { value: "", label: "Mọi trạng thái" },
  { value: "open", label: "Đang mở" },
  { value: "past_due", label: "Quá hạn" },
  { value: "closed", label: "Đã đóng" },
  { value: "awaiting_finalization", label: "Còn bài chờ chốt" },
  { value: "draft", label: "Nháp" },
  { value: "scheduled", label: "Hẹn giờ" },
];

const KIND_OPTIONS: OptionSelectItem[] = [
  { value: "", label: "Mọi loại" },
  { value: "code", label: "Code" },
  { value: "multiple_choice", label: "Trắc nghiệm" },
  { value: "essay", label: "Tự luận" },
];

export type DueRange = "" | "today" | "next7" | "past7";

const DUE_OPTIONS: OptionSelectItem[] = [
  { value: "", label: "Mọi hạn nộp" },
  { value: "today", label: "Hôm nay" },
  { value: "next7", label: "7 ngày tới" },
  { value: "past7", label: "Đã qua 7 ngày" },
];

const SORT_OPTIONS: OptionSelectItem[] = [
  { value: "due_asc", label: "Hạn gần nhất" },
  { value: "due_desc", label: "Hạn xa nhất" },
  { value: "awaiting_desc", label: "Nhiều bài chờ chốt" },
  { value: "created_desc", label: "Mới tạo" },
  { value: "title_asc", label: "Tên A → Z" },
];

/** Khoảng hạn → `due_from`/`due_to` (RFC3339). Tính một lần lúc chọn để khoá cache không đổi theo từng giây. */
export function dueRangeParams(range: DueRange, now: Date = new Date()): { due_from?: string; due_to?: string } {
  const day = 86_400_000;
  if (range === "today") {
    // "Hôm nay" theo giờ Việt Nam, không theo múi giờ của máy.
    const { from, to } = vnTodayRange(now);
    return { due_from: from, due_to: to };
  }
  if (range === "next7") return { due_from: now.toISOString(), due_to: new Date(now.getTime() + 7 * day).toISOString() };
  if (range === "past7") return { due_from: new Date(now.getTime() - 7 * day).toISOString(), due_to: now.toISOString() };
  return {};
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function AllAssignmentsList({ scope }: { scope: ManageScope }) {
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [due, setDue] = useState<{ range: DueRange; params: { due_from?: string; due_to?: string } }>({ range: "", params: {} });
  const [sort, setSort] = useState<AssignmentListSort>("due_asc");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q, 300);

  const { data: classes } = useMyClasses();
  const classOptions = useMemo<OptionSelectItem[]>(
    () => [{ value: "", label: "Tất cả lớp" }, ...(classes ?? []).map((c) => ({ value: c.id, label: c.name }))],
    [classes]
  );

  const params: TeacherAssignmentListParams = {
    scope,
    class_id: classId || undefined,
    status: status ? [status as AssignmentListStatusFilter] : undefined,
    kind: kind ? [kind as AssignmentKind] : undefined,
    ...due.params,
    q: debouncedQ.trim() || undefined,
    sort,
    page,
    page_size: LIST_PAGE_SIZE,
  };
  const { data, isLoading, isFetching, error, refetch } = useTeacherAssignmentList(params);

  // Đổi bộ lọc thì về trang 1.
  const set = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  const items = data?.items ?? [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6" role="search" aria-label="Lọc bài tập">
        <div className="lg:col-span-2">
          <Input label="Tìm bài tập" placeholder="Nhập tên bài" value={q} onChange={(e) => set(setQ)(e.target.value)} />
        </div>
        <FilterSelect id="filter-class" label="Lớp" value={classId} options={classOptions} onChange={set(setClassId)} />
        <FilterSelect id="filter-status" label="Trạng thái" value={status} options={STATUS_OPTIONS} onChange={set(setStatus)} />
        <FilterSelect id="filter-kind" label="Loại" value={kind} options={KIND_OPTIONS} onChange={set(setKind)} />
        <FilterSelect
          id="filter-due"
          label="Khoảng hạn"
          value={due.range}
          options={DUE_OPTIONS}
          onChange={(v) => {
            setDue({ range: v as DueRange, params: dueRangeParams(v as DueRange) });
            setPage(1);
          }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {data ? `${data.total} bài tập` : ""}
          {isFetching && data ? " · đang cập nhật…" : ""}
        </p>
        <div className="flex items-center gap-2">
          <Label htmlFor="filter-sort" className="text-sm text-muted-foreground">
            Sắp xếp
          </Label>
          <OptionSelect
            id="filter-sort"
            value={sort}
            options={SORT_OPTIONS}
            onValueChange={(v) => set(setSort)(v as AssignmentListSort)}
            className="w-48"
          />
        </div>
      </div>

      {isLoading ? (
        <SectionSkeleton kind="table" label="Đang tải danh sách bài tập" />
      ) : error ? (
        <div role="alert" className="space-y-2 py-8 text-center text-sm">
          <p className="text-muted-foreground">{getErrorMessage(error, "Không tải được danh sách bài tập")}</p>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Không có bài tập nào khớp bộ lọc.</p>
      ) : (
        <div className="overflow-x-auto">
          <Table className="min-w-[760px]">
            <caption className="sr-only">Danh sách bài tập</caption>
            <TableHeader>
              <TableRow>
                <TableHead>Bài tập</TableHead>
                <TableHead>Lớp</TableHead>
                <TableHead>Hạn nộp</TableHead>
                <TableHead className="text-right">Đã nộp</TableHead>
                <TableHead className="text-right">Chờ chốt</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((a) => {
                const awaiting = a.awaiting_finalization_count + a.needs_manual_grading_count;
                const published = a.status !== "draft" && a.status !== "scheduled";
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Link href={assignmentHref(a.id)} className="font-medium hover:underline">
                        {a.title}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {KIND_LABEL[a.kind] ?? a.kind} · {a.session_id ? "theo buổi" : "cả lớp"}
                      </span>
                    </TableCell>
                    <TableCell>{a.class_name ?? "—"}</TableCell>
                    <TableCell>
                      {a.end_time ? formatShortDateTime(a.end_time) : "—"}
                      {a.status === "open" && a.end_time && (
                        <span className="block text-xs text-muted-foreground">{timeLeftLabel(a.end_time)}</span>
                      )}
                      {a.status === "scheduled" && a.start_time && (
                        <span className="block text-xs text-muted-foreground">Giao lúc {formatShortDateTime(a.start_time)}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{published ? `${a.submitted_count}/${a.student_count}` : "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{published ? awaiting : "—"}</TableCell>
                    <TableCell>{STATUS_LABEL[a.status] ?? a.status}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                      {awaiting > 0 && canWriteAssignment(a) ? (
                        <Button size="sm" variant="outline" asChild>
                          <Link href={quickGradeHref(a.id)} aria-label={`Chấm nhanh ${a.title}`}>
                            Chấm nhanh
                          </Link>
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" asChild>
                          <Link href={assignmentHref(a.id)} aria-label={`Mở ${a.title}`}>
                            Mở
                          </Link>
                        </Button>
                      )}
                      {/* Backend cũ chưa trả `zero_grade_allowed`: không hiện (danh sách trước đây không có nút này). */}
                      {zeroGradeVisible(a, false) && a.unresolved_missing_count > 0 && (
                        <ZeroGradesAction
                          assignmentId={a.id}
                          assignmentTitle={a.title}
                          count={a.unresolved_missing_count}
                          ariaLabel={`Cho 0 điểm học viên chưa nộp ${a.title}`}
                        />
                      )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {data && <PaginationControls page={page} totalCount={data.total} pageSize={LIST_PAGE_SIZE} onPageChange={setPage} />}
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: OptionSelectItem[];
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label htmlFor={id} className="mb-2 block">
        {label}
      </Label>
      <OptionSelect id={id} value={value} options={options} onValueChange={onChange} />
    </div>
  );
}
