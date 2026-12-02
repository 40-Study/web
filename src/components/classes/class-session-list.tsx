"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Ban, CalendarPlus, Wand2 } from "lucide-react";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useRunAtNextSessionStart } from "@/hooks/use-run-at-next-session-start";
import { useAllClassSessions, useCancelSession } from "@/hooks/queries/use-sessions";
import { pageContainingToday, vnToday } from "@/lib/class-session-paging";
import { toTimeOfDay } from "@/lib/class-schedule-validation";
import { formatVnDateOnly, hasVnSessionEnded, hasVnSessionStarted, isVnSessionUpcoming } from "@/lib/vn-datetime";
import type { ClassSession, SessionStatus } from "@/services/session.service";

const PAGE_SIZE = 20;

const STATUS_META: Record<SessionStatus, { label: string; variant: "default" | "success" | "warning" | "outline" | "destructive" }> = {
  scheduled: { label: "Đã lên lịch", variant: "default" },
  in_progress: { label: "Đang diễn ra", variant: "warning" },
  completed: { label: "Đã kết thúc", variant: "success" },
  cancelled: { label: "Đã huỷ", variant: "destructive" },
};

/**
 * Q6-T04: backend không bao giờ chuyển buổi sang "Đã kết thúc" lúc chạy nên buổi đã qua vẫn là `scheduled` và hiện
 * "Đã lên lịch" cạnh buổi sắp tới. Suy trạng thái hiển thị từ giờ VN: đã qua giờ kết thúc -> "Đã diễn ra"; đã bắt đầu
 * mà chưa kết thúc -> "Đang diễn ra". Chỉ áp cho `scheduled`; trạng thái backend khác giữ nguyên.
 */
export const SESSION_HELD_META = { label: "Đã diễn ra", variant: "outline" } as const;

export function sessionDisplayMeta(s: ClassSession, now: Date = new Date()) {
  // Backend mới (có `attendance_complete`) đã tính `status` theo giờ VN lúc đọc: dùng thẳng, không suy lại ở client.
  if (s.status === "scheduled" && s.attendance_complete === undefined) {
    if (hasVnSessionEnded(s.date, s.end_time, now, s.start_time)) return SESSION_HELD_META;
    // Chỉ "Đang diễn ra" khi CHỨNG MINH được đã bắt đầu; thiếu/sai giờ bắt đầu thì giữ "Đã lên lịch" (không tuyên bố thứ không biết).
    if (hasVnSessionStarted(s.date, s.start_time, now)) return STATUS_META.in_progress;
  }
  return STATUS_META[s.status] ?? STATUS_META.scheduled;
}

/**
 * Tiến độ điểm danh của một buổi (backend mới): "Đã điểm danh đủ" khi mọi học viên đều có dòng điểm danh, "Đã điểm danh
 * a/b" khi mới có một phần. Không hiện khi chưa có dòng nào hay backend cũ không trả số liệu.
 */
export function attendanceProgressMeta(s: ClassSession) {
  if (s.attendance_complete) return { label: "Đã điểm danh đủ", variant: "success" } as const;
  const done = s.attendance_count ?? 0;
  const total = s.student_count ?? 0;
  if (done > 0 && total > 0) return { label: `Đã điểm danh ${done}/${total}`, variant: "outline" } as const;
  return null;
}

/** Các buổi học cụ thể của lớp (theo ngày tăng dần, 20 buổi/trang) kèm nút tạo buổi từ lịch tuần và thêm buổi lẻ khi `canWrite`. */
export function ClassSessionList({
  classId,
  canWrite,
  hasSchedules,
  onGenerate,
  onAdd,
}: {
  classId: string;
  canWrite: boolean;
  hasSchedules: boolean;
  onGenerate: () => void;
  onAdd: () => void;
}) {
  const [page, setPage] = useState(1);
  // Q8-T06: lấy MỌI buổi rồi phân trang tại chỗ; lần đầu có dữ liệu thì nhảy tới trang chứa hôm nay (danh sách xếp cũ trước).
  const query = useAllClassSessions(classId);
  const cancel = useCancelSession(classId);
  // Q5-T02: buổi đang chờ xác nhận huỷ (null = đóng hộp thoại).
  const [cancelling, setCancelling] = useState<ClassSession | null>(null);
  const allSessions = useMemo(() => query.data?.sessions ?? [], [query.data]);
  // Tới giờ bắt đầu buổi sắp tới gần nhất thì lấy lại danh sách: huy hiệu "Đã lên lịch" tự đổi, không phải tải lại trang.
  useRunAtNextSessionStart(allSessions, () => void query.refetch());
  const total = allSessions.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Ghi nhớ lớp đã nhảy tới hôm nay: đổi `classId` mà không remount thì nhảy lại cho lớp mới.
  const jumpedForClass = useRef<string | null>(null);
  useEffect(() => {
    if (jumpedForClass.current === classId || allSessions.length === 0) return;
    jumpedForClass.current = classId;
    setPage(pageContainingToday(allSessions, PAGE_SIZE));
  }, [allSessions, classId]);
  const today = vnToday(new Date());
  // Mở tab ở trang chứa hôm nay (xem effect nhảy trang) rồi cuộn tới dòng hôm nay đúng một lần mỗi lớp; chỉ cuộn khi
  // dòng đang ngoài màn hình, và không cuộn lại khi người dùng tự chuyển trang.
  const todayRowRef = useRef<HTMLLIElement | null>(null);
  const scrolledForClass = useRef<string | null>(null);
  useEffect(() => {
    const row = todayRowRef.current;
    if (!row || scrolledForClass.current === classId) return;
    scrolledForClass.current = classId;
    const rect = row.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) row.scrollIntoView?.({ block: "center" });
  });
  const currentPage = Math.min(page, pageCount);
  const sessions = allSessions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">Buổi học ({total})</CardTitle>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={onGenerate}
              disabled={!hasSchedules}
              title={hasSchedules ? undefined : "Thêm lịch học hằng tuần trước"}
            >
              <Wand2 className="mr-1 h-4 w-4" aria-hidden="true" /> Tạo buổi từ lịch tuần
            </Button>
            <Button size="sm" variant="outline" onClick={onAdd}>
              <CalendarPlus className="mr-1 h-4 w-4" aria-hidden="true" /> Thêm buổi học lẻ
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <QueryState
          hasData={query.data !== undefined}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          onRetry={() => query.refetch()}
          isEmpty={sessions.length === 0}
          emptyTitle="Chưa có buổi học nào"
          emptyDescription="Tạo buổi từ lịch tuần hoặc thêm một buổi học lẻ để bắt đầu điểm danh."
        >
          <ul className="divide-y divide-border">
            {sessions.map((s) => {
              const meta = sessionDisplayMeta(s);
              const progress = attendanceProgressMeta(s);
              // Buổi hôm nay (giờ VN) có nền khác và nhãn "Hôm nay" để tìm ra ngay trong danh sách dài.
              const isToday = s.date.slice(0, 10) === today;
              return (
                <li
                  key={s.id}
                  ref={isToday ? todayRowRef : undefined}
                  data-today={isToday || undefined}
                  className={`flex flex-wrap items-center justify-between gap-2 py-2 text-sm ${isToday ? "-mx-2 rounded-md bg-primary-50 px-2 dark:bg-primary-950" : ""}`}
                >
                  <div className="min-w-0">
                    {/* div, không phải p: Badge là div, đặt trong p thì HTML sai và React báo lỗi hydration. */}
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      <span>{formatVnDateOnly(s.date)} · {toTimeOfDay(s.start_time)}–{toTimeOfDay(s.end_time)}</span>
                      {isToday && <Badge variant="default" className="whitespace-nowrap border border-primary-200 dark:border-primary-800">Hôm nay</Badge>}
                    </div>
                    {s.lesson_title && (
                      <p className="truncate text-xs text-foreground/80">
                        <span className="text-muted-foreground">Bài: </span>{s.lesson_title}
                      </p>
                    )}
                    {s.topic && <p className="truncate text-xs text-muted-foreground">{s.topic}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {progress && <Badge variant={progress.variant} className="whitespace-nowrap">{progress.label}</Badge>}
                    <Badge variant={meta.variant} className="whitespace-nowrap">{meta.label}</Badge>
                    {/* Q5-T02 (M1): backend không tự chuyển buổi sang "Đã kết thúc" nên chỉ buổi CHƯA bắt đầu mới huỷ được. */}
                    {/* Q6-T04: chỗ nút luôn được giữ (kể cả khi trống) để huy hiệu các dòng thẳng hàng. */}
                    {canWrite && (
                      <span className="inline-flex min-w-[6.5rem] justify-end">
                        {s.status === "scheduled" && isVnSessionUpcoming(s.date, s.start_time) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => setCancelling(s)}
                          >
                            <Ban className="mr-1 h-4 w-4" aria-hidden="true" /> Huỷ buổi
                          </Button>
                        )}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </QueryState>
        {pageCount > 1 && (
          <div className="flex items-center justify-between text-sm">
            <Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
              Trang trước
            </Button>
            <span className="text-muted-foreground">Trang {currentPage} / {pageCount}</span>
            <Button size="sm" variant="outline" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>
              Trang sau
            </Button>
          </div>
        )}
      </CardContent>
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(next) => {
          if (!next && !cancel.isPending) setCancelling(null);
        }}
        title="Huỷ buổi học?"
        description={
          cancelling
            ? `Buổi học ${formatVnDateOnly(cancelling.date)} · ${toTimeOfDay(cancelling.start_time)}–${toTimeOfDay(cancelling.end_time)} sẽ chuyển sang "Đã huỷ" và lịch nhắc học của buổi cũng ngừng. Học viên sẽ không điểm danh được buổi này.${cancelling.lesson_title ? ` Bài "${cancelling.lesson_title}" sẽ lùi sang buổi kế tiếp, bài của các buổi sau cũng lùi theo, và một buổi bù được thêm ở cuối lịch. Giảng viên, học viên và phụ huynh được thông báo. Buổi đã huỷ không mở lại được.` : ""}`
            : undefined
        }
        confirmLabel="Huỷ buổi học"
        cancelLabel="Giữ lại"
        destructive
        pending={cancel.isPending}
        onConfirm={() => {
          if (!cancelling) return;
          cancel.mutate({ sessionId: cancelling.id }, { onSettled: () => setCancelling(null) });
        }}
      />
    </Card>
  );
}
