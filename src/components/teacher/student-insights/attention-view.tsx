"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryState } from "@/components/common/query-state";
import {
  useDismissAlerts,
  useRecomputeAlerts,
  useStudentAlertPages,
  useStudentAlerts,
  useStudentInsightList,
} from "@/hooks/queries/use-student-insights";
import { formatVnDate } from "@/lib/vn-datetime";
import { SIGNAL_COUNT_LABEL, SIGNAL_LABEL, insightErrorMessage } from "@/lib/student-insight";
import {
  ALERT_SIGNALS,
  type AlertSignal,
  type StudentAlert,
} from "@/services/student-insight.service";
import { ALL, ClassFilterSelect, DismissAlertsDialog, LevelIndicator, StudentContactActions } from "./shared";

/** Một dòng "cần chú ý" = một học viên trong một lớp, gộp mọi tín hiệu đang mở (mỗi tín hiệu là một cảnh báo ở backend). */
export interface AttentionRow {
  key: string;
  student: StudentAlert["student"];
  class: StudentAlert["class"];
  level: StudentAlert["student_alert_level"];
  parents: StudentAlert["parents"];
  alerts: StudentAlert[];
}

/** Gộp theo (học viên, lớp), giữ thứ tự backend (số cảnh báo mở giảm dần, rồi mới nhất). */
export function groupAlerts(items: StudentAlert[]): AttentionRow[] {
  const rows = new Map<string, AttentionRow>();
  for (const a of items) {
    const key = `${a.student.id}:${a.class.id}`;
    const row = rows.get(key);
    if (row) row.alerts.push(a);
    else
      rows.set(key, {
        key,
        student: a.student,
        class: a.class,
        level: a.student_alert_level,
        parents: a.parents ?? [],
        alerts: [a],
      });
  }
  return [...rows.values()];
}

export function AttentionView() {
  const [classId, setClassId] = useState(ALL);
  const [signal, setSignal] = useState<AlertSignal | typeof ALL>(ALL);
  const [level, setLevel] = useState<"high" | "medium" | typeof ALL>(ALL);
  const [showDismissed, setShowDismissed] = useState(false);
  const [dismissTarget, setDismissTarget] = useState<AttentionRow | null>(null);
  const [recomputeMessage, setRecomputeMessage] = useState("");

  const class_id = classId === ALL ? undefined : classId;
  const alertsQuery = useStudentAlertPages({
    class_id,
    signal: signal === ALL ? undefined : signal,
    level: level === ALL ? undefined : level,
    status: "open",
  });
  // Số lượt học viên (mỗi học viên tính một lần cho mỗi lớp) cần chú ý / tổng, cùng phạm vi lớp đang lọc. Hai request
  // page_size=1; khoá trùng với số trên tab của trang nên react-query dùng chung, không gọi lại.
  const attentionTotal = useStudentInsightList({ class_id, alert_level: "any", page_size: 1 });
  const allTotal = useStudentInsightList({ class_id, page_size: 1 });
  const dismissedQuery = useStudentAlerts({ class_id, status: "dismissed", page_size: 20 }, { enabled: showDismissed });

  const dismiss = useDismissAlerts();
  const recompute = useRecomputeAlerts();

  const pages = alertsQuery.data?.pages;
  const rows = useMemo(() => groupAlerts((pages ?? []).flatMap((p) => p.items)), [pages]);
  const firstPage = pages?.[0];
  const bySignal = firstPage?.by_signal ?? {};
  const hasFilter = signal !== ALL || level !== ALL;

  const runRecompute = () => {
    if (!class_id) return;
    setRecomputeMessage("Đang tính lại…");
    recompute.mutate(class_id, {
      onSuccess: (r) =>
        setRecomputeMessage(`Đã tính lại: ${r.opened} cảnh báo mới, ${r.updated} cập nhật, ${r.closed} đã đóng.`),
      onError: (error) => setRecomputeMessage(insightErrorMessage(error, "Chưa tính lại được, vui lòng thử lại.")),
    });
  };

  return (
    <div className="space-y-5">
      <div>
        {attentionTotal.data && allTotal.data ? (
          <p className="tabular-nums">
            <span className="text-3xl font-bold">{attentionTotal.data.total.toLocaleString("vi-VN")}</span>{" "}
            <span className="text-base font-medium text-muted-foreground">
              / {allTotal.data.total.toLocaleString("vi-VN")} lượt học viên
            </span>
            <span className="block text-[13px] text-muted-foreground">
              đang cần chú ý (mỗi học viên tính một lần cho mỗi lớp)
            </span>
          </p>
        ) : (
          <Skeleton className="h-12 w-40" />
        )}
        {firstPage && (
          <ul className="mt-2 flex flex-wrap gap-x-[18px] gap-y-1 text-[13px] text-muted-foreground" aria-label="Số học viên theo tín hiệu">
            {ALERT_SIGNALS.filter((s) => (bySignal[s] ?? 0) > 0).map((s) => (
              <li key={s}>
                <b className="font-semibold text-foreground">{bySignal[s]}</b> {SIGNAL_COUNT_LABEL[s]}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ClassFilterSelect value={classId} onChange={(v) => { setClassId(v); setRecomputeMessage(""); }} />
        <Select value={signal} onValueChange={(v) => setSignal(v as AlertSignal | typeof ALL)}>
          <SelectTrigger className="w-full sm:w-[200px]" aria-label="Tín hiệu">
            <SelectValue placeholder="Mọi tín hiệu" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Mọi tín hiệu</SelectItem>
            {ALERT_SIGNALS.map((s) => (
              <SelectItem key={s} value={s}>
                {SIGNAL_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={level} onValueChange={(v) => setLevel(v as "high" | "medium" | typeof ALL)}>
          <SelectTrigger className="w-full sm:w-[160px]" aria-label="Mức cảnh báo">
            <SelectValue placeholder="Mọi mức" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Mọi mức</SelectItem>
            <SelectItem value="high">Cao</SelectItem>
            <SelectItem value="medium">Trung bình</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={runRecompute}
          disabled={!class_id || recompute.isPending}
          title={class_id ? "Tính lại cảnh báo của lớp này ngay" : "Chọn một lớp để tính lại"}
        >
          <RefreshCw className={recompute.isPending ? "mr-1.5 h-4 w-4 animate-spin" : "mr-1.5 h-4 w-4"} aria-hidden="true" />
          Tính lại
        </Button>
      </div>
      <p className="text-[13px] text-muted-foreground" role="status" aria-live="polite">
        {recomputeMessage}
      </p>

      <QueryState
        isLoading={alertsQuery.isLoading}
        isError={alertsQuery.isError}
        error={alertsQuery.error}
        hasData={pages !== undefined}
        isEmpty={rows.length === 0}
        emptyTitle={hasFilter || class_id ? "Không có học viên phù hợp bộ lọc" : "Chưa có học viên nào cần chú ý"}
        emptyDescription={hasFilter || class_id ? "Thử bỏ bớt bộ lọc." : "Danh sách được cập nhật mỗi sáng và sau mỗi buổi học."}
        onRetry={() => alertsQuery.refetch()}
      >
        <ul className="border-t" aria-label="Học viên cần chú ý">
          {rows.map((row) => (
            <li key={row.key} className="flex flex-col gap-3 border-b py-3.5 sm:flex-row sm:items-start sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  <Link
                    href={`/teacher/students/${row.student.id}`}
                    className="text-foreground hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {row.student.name}
                  </Link>{" "}
                  <span className="text-[13px] font-normal text-muted-foreground">· {row.class.name}</span>{" "}
                  <LevelIndicator level={row.level} className="ml-1.5 text-[13px]" />
                </p>
                <ul className="mt-0.5 list-disc pl-5 text-[13px] leading-[21px] marker:text-muted-foreground">
                  {row.alerts.map((a) => (
                    <li key={a.id}>
                      <span className="sr-only">{SIGNAL_LABEL[a.signal]}: </span>
                      {a.reason}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <StudentContactActions student={row.student} parents={row.parents} />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-3 text-[13px]"
                  onClick={() => setDismissTarget(row)}
                  aria-label={`Gỡ cảnh báo cho ${row.student.name}, lớp ${row.class.name}`}
                >
                  Gỡ cảnh báo
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {alertsQuery.hasNextPage && (
          <div className="mt-3 flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void alertsQuery.fetchNextPage()}
              isLoading={alertsQuery.isFetchingNextPage}
            >
              Xem thêm
            </Button>
            <span className="text-[13px] text-muted-foreground">
              Đã tải {(pages ?? []).reduce((n, p) => n + p.items.length, 0)}/{firstPage?.total ?? 0} tín hiệu
            </span>
          </div>
        )}
      </QueryState>

      <details className="mt-5" onToggle={(e) => setShowDismissed((e.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer text-[13px] text-muted-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Đã gỡ gần đây
        </summary>
        <div aria-live="polite">
          {dismissedQuery.isLoading ? (
            <Skeleton className="mt-3 h-10 w-full" />
          ) : dismissedQuery.isError ? (
            <p className="mt-3 text-[13px] text-muted-foreground">{insightErrorMessage(dismissedQuery.error)}</p>
          ) : (dismissedQuery.data?.items.length ?? 0) === 0 ? (
            showDismissed && <p className="mt-3 text-[13px] text-muted-foreground">Chưa gỡ cảnh báo nào.</p>
          ) : (
            <ul>
              {dismissedQuery.data?.items.map((a) => (
                <li key={a.id} className="border-b py-3">
                  <p className="font-medium">
                    {a.student.name} <span className="text-[13px] font-normal text-muted-foreground">· {a.class.name}</span>
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    Gỡ {formatVnDate(a.dismissed_at)}
                    {a.dismiss_note ? ` · “${a.dismiss_note}”` : ""} · tín hiệu: {SIGNAL_LABEL[a.signal].toLowerCase()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <DismissAlertsDialog
        open={dismissTarget !== null}
        onOpenChange={(open) => !open && setDismissTarget(null)}
        studentName={dismissTarget?.student.name ?? ""}
        className={dismissTarget?.class.name ?? ""}
        count={dismissTarget?.alerts[0]?.student_open_alerts ?? dismissTarget?.alerts.length ?? 0}
        isPending={dismiss.isPending}
        onConfirm={(note) => {
          if (!dismissTarget) return;
          dismiss.mutate(
            { studentId: dismissTarget.student.id, classId: dismissTarget.class.id, note },
            { onSuccess: () => setDismissTarget(null) }
          );
        }}
      />
    </div>
  );
}
