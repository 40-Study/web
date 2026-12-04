"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MessageUserButton } from "@/components/chat/message-user-button";
import { QueryState } from "@/components/common/query-state";
import { useStudentInsightList } from "@/hooks/queries/use-student-insights";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { LEVEL_LABEL, formatAvgScore, formatInactiveDays, formatRate } from "@/lib/student-insight";
import { buildCsv, downloadCsv } from "@/lib/csv-export";
import { teacherService } from "@/services/teacher.service";
import { studentInsightService } from "@/services/student-insight.service";
import { groupStudents } from "@/app/(teacher)/teacher/students/group-students";
import { toast } from "sonner";
import { UnassignedStudents } from "./unassigned-students";
import { cn } from "@/lib/utils";
import type {
  AlertLevel,
  AlertSignal,
  InsightSortKey,
  StudentInsightParams,
  StudentInsightRow,
} from "@/services/student-insight.service";
import { ALL, ClassFilterSelect, LevelIndicator, useManagedClasses } from "./shared";

export const INSIGHT_PAGE_SIZE = 20;

export interface StudentListState {
  q: string;
  courseId: string;
  classId: string;
  alertLevel: AlertLevel | typeof ALL;
  sort: InsightSortKey;
  order: "asc" | "desc";
  page: number;
}

export const DEFAULT_LIST_STATE: StudentListState = {
  q: "",
  courseId: ALL,
  classId: ALL,
  alertLevel: ALL,
  sort: "alert_level",
  order: "desc",
  page: 1,
};

/** Tham số GET /teachers/me/student-insights từ trạng thái bảng (bỏ trống bộ lọc "tất cả"). */
export function buildInsightListParams(state: StudentListState): StudentInsightParams {
  return {
    q: state.q.trim() || undefined,
    course_id: state.courseId === ALL ? undefined : state.courseId,
    class_id: state.classId === ALL ? undefined : state.classId,
    alert_level: state.alertLevel === ALL ? undefined : state.alertLevel,
    sort: state.sort,
    order: state.order,
    page: state.page,
    page_size: INSIGHT_PAGE_SIZE,
  };
}

/**
 * Bấm lại cột đang sắp: đảo chiều. Cột mới: cảnh báo giảm dần (nặng trước); chỉ số và "Học gần nhất" tăng dần — với
 * "Học gần nhất" là ngày học cũ nhất trước (lâu chưa học lên đầu). Chưa có dữ liệu luôn xếp cuối (backend).
 */
export function nextSort(state: StudentListState, key: InsightSortKey): Pick<StudentListState, "sort" | "order"> {
  if (state.sort === key) return { sort: key, order: state.order === "asc" ? "desc" : "asc" };
  return { sort: key, order: key === "alert_level" ? "desc" : "asc" };
}

/** Mô tả chiều sắp xếp đang áp cho tiêu đề cột (title + đọc màn hình). */
export function sortHint(key: InsightSortKey, order: "asc" | "desc"): string {
  if (key === "last_active") return order === "asc" ? "lâu chưa học nhất lên đầu" : "mới học gần đây lên đầu";
  if (key === "alert_level") return order === "desc" ? "nhiều cảnh báo nhất lên đầu" : "ít cảnh báo nhất lên đầu";
  if (key === "name" || key === "class") return order === "asc" ? "A đến Z" : "Z đến A";
  return order === "asc" ? "thấp nhất lên đầu" : "cao nhất lên đầu";
}

interface Column {
  key: InsightSortKey | null;
  label: string;
  numeric?: boolean;
}

const COLUMNS: Column[] = [
  { key: "name", label: "Học viên" },
  { key: "class", label: "Lớp" },
  { key: "attendance_rate", label: "Chuyên cần", numeric: true },
  { key: "submission_rate", label: "Tỉ lệ nộp", numeric: true },
  { key: "avg_score", label: "Điểm TB (/10)", numeric: true },
  { key: "alert_level", label: "Cảnh báo" },
  { key: "last_active", label: "Học gần nhất" },
];

const RED = "text-red-700 dark:text-red-400";

function flagged(row: StudentInsightRow, signal: AlertSignal) {
  return row.signals?.includes(signal) ? RED : undefined;
}

/** Chữ đỏ không đủ cho người không phân biệt màu / dùng trình đọc màn hình. */
function FlagNote({ row, signal }: { row: StudentInsightRow; signal: AlertSignal }) {
  return row.signals?.includes(signal) ? <span className="sr-only"> (đang cảnh báo)</span> : null;
}

export function StudentListView() {
  const [state, setState] = useState<StudentListState>(DEFAULT_LIST_STATE);
  const debouncedQ = useDebouncedValue(state.q, 300);
  const params = useMemo(() => buildInsightListParams({ ...state, q: debouncedQ }), [state, debouncedQ]);
  const query = useStudentInsightList(params);
  const { classes } = useManagedClasses();

  const courseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of classes) if (c.course_id && !seen.has(c.course_id)) seen.set(c.course_id, c.course_name ?? "Khoá học");
    return [...seen.entries()];
  }, [classes]);

  const [exporting, setExporting] = useState(false);
  /** Xuất đúng các dòng khớp bộ lọc đang áp (mọi trang), ghép mã HS / phụ huynh / SĐT từ /teachers/me/students. */
  const exportCsv = async () => {
    setExporting(true);
    try {
      const [rows, roster] = await Promise.all([
        studentInsightService.listAllStudents(params),
        teacherService.getMyStudents(200),
      ]);
      const byId = new Map(groupStudents(roster).map((s) => [s.id, s]));
      const csv = buildCsv([
        [
          "Mã học viên",
          "Họ tên",
          "Tên đăng nhập",
          "Lớp",
          "Khoá học",
          "Chuyên cần (%)",
          "Tỉ lệ nộp (%)",
          "Điểm TB (/10)",
          "Cảnh báo",
          "Học gần nhất",
          "Phụ huynh",
          "SĐT phụ huynh",
        ],
        ...rows.map((r) => {
          const info = byId.get(r.student.id);
          return [
            info?.studentId ?? "",
            r.student.name,
            r.student.user_name,
            r.class.name,
            r.class.course_title ?? "",
            r.metrics.attendance_rate === null ? "" : String(r.metrics.attendance_rate),
            r.metrics.submission_rate === null ? "" : String(r.metrics.submission_rate),
            r.metrics.avg_score === null ? "" : formatAvgScore(r.metrics.avg_score),
            r.alert_level === "none" ? "" : LEVEL_LABEL[r.alert_level],
            r.last_active_date ?? "",
            info?.parentName ?? "",
            info?.parentPhone ?? "",
          ];
        }),
      ]);
      downloadCsv("hoc-vien-theo-bo-loc.csv", csv);
    } catch {
      toast.error("Không xuất được danh sách học viên, vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  };

  const update = (patch: Partial<StudentListState>) => setState((s) => ({ ...s, page: 1, ...patch }));
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / INSIGHT_PAGE_SIZE));
  const filtered = state.q.trim() !== "" || state.courseId !== ALL || state.classId !== ALL || state.alertLevel !== ALL;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[280px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tên hoặc tên đăng nhập"
            aria-label="Tìm học viên"
            value={state.q}
            onChange={(e) => update({ q: e.target.value })}
          />
        </div>
        <Select value={state.courseId} onValueChange={(v) => update({ courseId: v })}>
          <SelectTrigger className="w-full sm:w-[220px]" aria-label="Khoá học">
            <SelectValue placeholder="Tất cả khoá" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Tất cả khoá</SelectItem>
            {courseOptions.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ClassFilterSelect value={state.classId} onChange={(v) => update({ classId: v })} />
        <Select value={state.alertLevel} onValueChange={(v) => update({ alertLevel: v as StudentListState["alertLevel"] })}>
          <SelectTrigger className="w-full sm:w-[200px]" aria-label="Mức cảnh báo">
            <SelectValue placeholder="Mọi mức cảnh báo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Mọi mức cảnh báo</SelectItem>
            <SelectItem value="high">Cao</SelectItem>
            <SelectItem value="medium">Trung bình</SelectItem>
            <SelectItem value="none">Không cảnh báo</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="sm:ml-auto"
          onClick={() => void exportCsv()}
          isLoading={exporting}
          disabled={exporting || !query.data || total === 0}
        >
          Xuất CSV (theo bộ lọc)
        </Button>
      </div>

      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={query.data !== undefined}
        isEmpty={items.length === 0}
        emptyTitle={filtered ? "Không tìm thấy học viên phù hợp" : "Chưa có học viên nào trong lớp của bạn"}
        emptyDescription={filtered ? "Thử đổi từ khoá hoặc bỏ bớt bộ lọc." : "Học viên sẽ hiện ở đây khi được ghi danh vào lớp."}
        onRetry={() => query.refetch()}
      >
        <Card className="overflow-hidden">
          <Table className="min-w-[920px]">
            <TableCaption className="sr-only">Danh sách học viên, bấm tiêu đề cột để sắp xếp</TableCaption>
            <TableHeader>
              <TableRow>
                {COLUMNS.map((col) => {
                  const active = col.key !== null && state.sort === col.key;
                  const ariaSort = active ? (state.order === "asc" ? "ascending" : "descending") : "none";
                  const Icon = !active ? ArrowUpDown : state.order === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <TableHead key={col.label} scope="col" aria-sort={ariaSort} className={cn(col.numeric && "text-right")}>
                      {col.key ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn("-mx-2 h-8 gap-1 px-2 font-medium text-muted-foreground hover:text-foreground", active && "text-foreground")}
                          title={active ? `Đang sắp: ${sortHint(col.key, state.order)}` : `Sắp theo ${col.label.toLowerCase()}`}
                          onClick={() => setState((s) => ({ ...s, page: 1, ...nextSort(s, col.key as InsightSortKey) }))}
                        >
                          {col.label}
                          {active && <span className="sr-only">, {sortHint(col.key, state.order)}</span>}
                          <Icon className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                        </Button>
                      ) : (
                        col.label
                      )}
                    </TableHead>
                  );
                })}
                <TableHead scope="col">
                  <span className="sr-only">Thao tác</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => (
                <TableRow key={`${row.student.id}:${row.class.id}`} data-testid="insight-row">
                  <TableCell>
                    <Link
                      href={`/teacher/students/${row.student.id}`}
                      className="font-medium text-foreground hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {row.student.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">{row.student.user_name}</div>
                  </TableCell>
                  <TableCell>{row.class.name}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", flagged(row, "absent_streak"))}>
                    {formatRate(row.metrics.attendance_rate)}
                    <FlagNote row={row} signal="absent_streak" />
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums", flagged(row, "missed_assignments"))}>
                    {formatRate(row.metrics.submission_rate)}
                    <FlagNote row={row} signal="missed_assignments" />
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums", flagged(row, "score_drop"))}>
                    {formatAvgScore(row.metrics.avg_score)}
                    <FlagNote row={row} signal="score_drop" />
                  </TableCell>
                  <TableCell>
                    <LevelIndicator level={row.alert_level} />
                  </TableCell>
                  <TableCell className={flagged(row, "inactive")}>
                    {formatInactiveDays(row.inactive_days)}
                    <FlagNote row={row} signal="inactive" />
                  </TableCell>
                  <TableCell className="w-12">
                    <MessageUserButton userId={row.student.id} name={row.student.name} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </QueryState>

      {query.data && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-muted-foreground" role="status" aria-live="polite">
            Chữ đỏ: học viên đang có cảnh báo ở chỉ số đó. Hiển thị {items.length} trong tổng số{" "}
            {total.toLocaleString("vi-VN")} lượt học viên (mỗi học viên một dòng cho mỗi lớp).
          </p>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={state.page <= 1}
                onClick={() => setState((s) => ({ ...s, page: s.page - 1 }))}
                aria-label="Trang trước"
              >
                ‹
              </Button>
              <span className="px-2 text-sm text-muted-foreground">
                {state.page}/{totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={state.page >= totalPages}
                onClick={() => setState((s) => ({ ...s, page: s.page + 1 }))}
                aria-label="Trang sau"
              >
                ›
              </Button>
            </div>
          )}
        </div>
      )}

      <UnassignedStudents />
    </div>
  );
}
