"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AttendanceCardList } from "@/components/attendance/attendance-card-list";
import { AttendanceTable } from "@/components/attendance/attendance-table";
import { useAttendanceDraft } from "@/components/attendance/use-attendance-draft";
import { useRunAtNextSessionStart } from "@/hooks/use-run-at-next-session-start";
import { useClassStudentsByClassId } from "@/hooks/queries/use-classes";
import { useClassById } from "@/hooks/queries/use-class-manage";
import { isClassArchived } from "@/lib/class-status";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";
import { ResourceUnavailable, isResourceUnavailableError, unavailableStatus } from "@/components/common/resource-unavailable";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import { getErrorMessage } from "@/lib/error-messages";
import { ForbiddenError } from "@/lib/errors";
import { ATTENDANCE_NOT_STARTED_NOTE, sessionAttendanceAccess } from "@/lib/session-attendance-access";
import {
  useBulkMarkAttendance,
  useAllClassSessions,
  useSessionAttendances,
  useUpdateAttendance,
} from "@/hooks/queries/use-sessions";
import type { ClassSession } from "@/services/session.service";
import { groupAttendanceSessions } from "./attendance-session-order";
import { Label } from "@/components/ui/label";

function SessionOption({ session: s }: { session: ClassSession }) {
  const label =
    `${formatVnDateOnly(s.date)} · ${s.start_time}–${s.end_time}` +
    (s.topic ? ` · ${s.topic}` : "") +
    (s.status === "cancelled" ? " · Đã huỷ" : s.attendance_complete ? " · Đã điểm danh đủ" : "");
  return <SelectItem value={s.id}>{label}</SelectItem>;
}

/**
 * Lỗi tải danh sách điểm danh. 403 (ATTENDANCE_READ_FORBIDDEN hay FORBIDDEN) là thiếu quyền, thử lại vẫn 403: chỉ hiện
 * câu tiếng Việt, không nút "Thử lại". Lỗi mạng và 5xx vẫn cho thử lại.
 */
function RosterLoadError({ error, onRetry }: { error: unknown; onRetry: () => unknown }) {
  if (error instanceof ForbiddenError) {
    return (
      <QueryState isError error={new Error(getErrorMessage(error))}>
        {null}
      </QueryState>
    );
  }
  return (
    <QueryState isError error={error} onRetry={onRetry}>
      {null}
    </QueryState>
  );
}

export default function ClassAttendancePage() {
  const params = useParams();
  const classId = String(params.classId ?? "");

  const [sessionId, setSessionId] = useState("");
  // Q8-T07: buổi người dùng vừa chọn trong khi bản nháp điểm danh chưa lưu; chờ xác nhận bỏ nháp mới đổi.
  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null);

  const {
    data: sessionsData,
    isLoading: sessionsLoading,
    isError: sessionsError,
    error: sessionsErrorValue,
    refetch: refetchSessions,
  } = useAllClassSessions(
    // Q8-T06: đi hết mọi trang (backend chỉ trả tối đa 50 buổi/trang), không chỉ 50 buổi cũ nhất.
    classId
  );
  const groups = useMemo(() => groupAttendanceSessions(sessionsData?.sessions ?? []), [sessionsData]);
  const sessions = useMemo(() => [...groups.past, ...groups.upcoming], [groups]);

  // Mặc định chọn buổi gần nhất đã diễn ra (QA-B-09), không phải buổi xa nhất trong tương lai.
  useEffect(() => {
    if (!sessionId && groups.defaultId) setSessionId(groups.defaultId);
  }, [groups, sessionId]);

  const {
    data: students,
    isLoading: studentsLoading,
    isError: studentsError,
    error: studentsErrorValue,
    refetch: refetchStudents,
  } = useClassStudentsByClassId(classId);
  const {
    data: attendances,
    isLoading: attendancesLoading,
    isError: attendancesError,
    // Q11-T-01: số lần thất bại của lượt tải đang chạy (react-query thử lại 3 lần, mất ~2 s trước khi `isError` bật).
    failureCount: attendancesFailureCount,
    error: attendancesErrorValue,
    refetch: refetchAttendances,
  } = useSessionAttendances(sessionId);
  // Q10-T-01: lỗi tải (5xx, mất mạng) KHÔNG được hiện như "lớp chưa có buổi / chưa có học viên": giáo viên sẽ đi tạo lịch
  // trùng, hoặc lưu điểm danh đè lên bản ghi cũ chưa tải về. Còn dữ liệu cũ trong cache (refetch nền lỗi) thì giữ nguyên.
  const sessionsLoadFailed = sessionsError && !sessionsData;
  const rosterLoadFailed = (studentsError && !students) || (attendancesError && !attendances);
  // Q10 #147 M1: refetch điểm danh lỗi MÀ còn bản cũ trong cache: vẫn hiện bảng (đọc được) nhưng KHOÁ ghi. Sau một lần
  // lưu, invalidate rồi refetch lỗi sẽ dựng lại hàng từ bản ghi TRƯỚC lúc lưu (HS vừa lưu trông như chưa điểm danh, không
  // có attendanceId); sửa tiếp sẽ đi nhánh bulk-create, backend âm thầm bỏ qua HS đã có bản ghi => mất thay đổi nhưng UI báo thành công.
  // Q11-T-01: khoá NGAY khi lượt làm mới đã thất bại một lần (đang thử lại), không đợi hết các lần thử: ~2 s đó giáo viên còn sửa
  // được hàng rồi thấy nút tự khoá dưới tay. `failureCount` về 0 khi lượt mới bắt đầu hoặc thành công, nên tự mở khoá khi tải lại được.
  const attendancesFailing = attendancesError || (attendancesFailureCount ?? 0) > 0;
  const attendancesStale = attendancesFailing && !!attendances;
  // Q10 #147 M2 (#148): MỘT thông báo "dữ liệu cũ" cho cả trang (buổi học / học viên / điểm danh), không nuốt lỗi âm thầm.
  const stale = staleQueries([
    { isError: sessionsError, data: sessionsData, refetch: refetchSessions },
    { isError: studentsError, data: students, refetch: refetchStudents },
    { isError: attendancesFailing, data: attendances, refetch: refetchAttendances },
  ]);
  // Tới giờ bắt đầu của buổi sắp tới gần nhất: làm mới danh sách buổi (status do backend tính) và điểm danh một lần.
  useRunAtNextSessionStart(sessions, () => {
    void refetchSessions();
    if (sessionId) void refetchAttendances();
  });
  const retryRoster = () => Promise.all([studentsError ? refetchStudents() : null, attendancesError ? refetchAttendances() : null]);

  const { rows, setStatus, setNote, markAllPresent, reset, changes, hasChanges } =
    useAttendanceDraft(students, attendances);

  const bulkMark = useBulkMarkAttendance(sessionId);
  const updateOne = useUpdateAttendance(sessionId);
  const saving = bulkMark.isPending || updateOne.isPending;
  // Lớp lưu trữ chỉ đọc: backend từ chối ghi điểm danh (409 CLASS_ARCHIVED).
  const { data: classInfo } = useClassById(classId);
  const archived = isClassArchived(classInfo?.status);
  const selectedSession = sessions.find((s) => s.id === sessionId);
  // Quyền ghi theo `viewer` của buổi (backend mới): chỉ-xem thì khoá ghi + nêu rõ lý do. Chưa tới GIỜ BẮT ĐẦU (giờ VN) cũng khoá;
  // Q4-T07: buổi sau hôm nay luôn chưa điểm danh được dù thiếu giờ bắt đầu. Backend cũng chặn (422 ERR_SESSION_NOT_STARTED).
  const access = sessionAttendanceAccess(selectedSession);
  const viewOnly = access.reason === "view-only";
  const cancelled = access.reason === "cancelled";
  // Buổi huỷ không bao giờ "chưa tới giờ": đã có câu "Buổi học này đã bị huỷ" riêng ở dưới.
  const notStarted = access.reason === "not-started" || (!cancelled && groups.upcoming.some((s) => s.id === sessionId));
  // Chưa tải được danh sách học viên/điểm danh thì cũng khoá lưu: bảng không có dữ liệu thật để sửa. Lỗi điểm danh LÚC CÒN
  // bản cũ cũng khoá (attendancesStale): đọc được, không ghi được tới khi tải lại thành công.
  const readOnly = archived || viewOnly || cancelled || notStarted || rosterLoadFailed || attendancesStale;

  async function handleSave() {
    if (readOnly) return;
    const { toCreate, toUpdate } = changes;

    try {
      // Bản ghi mới đi 1 request bulk; bản ghi cũ BẮT BUỘC đi PUT riêng —
      // bulk sẽ âm thầm bỏ qua HS đã có bản ghi (xem use-attendance-draft.ts)
      if (toCreate.length > 0) {
        await bulkMark.mutateAsync({ attendances: toCreate });
      }
      for (const item of toUpdate) {
        await updateOne.mutateAsync({
          attendanceId: item.attendanceId,
          data: { status: item.status, note: item.note },
        });
      }

      reset();
      // Không toast success ở đây: useBulkMarkAttendance/useUpdateAttendance
      // đã tự toast bên trong, thêm nữa sẽ thành double-toast.
    } catch {
      // Giữ nguyên draft để giáo viên không mất dữ liệu đã nhập
      toast.error("Lưu điểm danh thất bại. Vui lòng thử lại.");
    }
  }

  // B-18: lớp không tồn tại hoặc của giảng viên khác (API 404/403) trước đây hiện trang điểm danh rỗng như lớp chưa có buổi.
  if (sessionsError && isResourceUnavailableError(sessionsErrorValue)) {
    return (<ResourceUnavailable status={unavailableStatus(sessionsErrorValue)} resourceLabel="lớp học" backHref="/teacher/classes" backLabel="Về Lớp học của tôi" />);
  }
  const loading = sessionsLoading || studentsLoading || attendancesLoading;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <header className="mb-6">
        <Link href={`/teacher/classes/${classId}`} className="mb-2 inline-block text-sm text-muted-foreground hover:text-foreground">
          ← Quản lý lớp
        </Link>
        <h1 className="text-2xl font-semibold text-foreground">
          {classInfo?.name ? `Điểm danh · ${classInfo.name}` : "Điểm danh"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chọn buổi học rồi đánh dấu trạng thái cho từng học viên.{" "}
          {/* Backend #164: đơn xin phép vắng của phụ huynh cho lớp này (duyệt thì ghi "Có phép"). */}
          <Link href={`/teacher/absence-requests?class_id=${classId}`} className="font-medium text-primary-600 hover:underline dark:text-primary-400">
            Đơn xin phép vắng
          </Link>
        </p>
      </header>

      {sessionsLoadFailed ? (
        <QueryState isError error={sessionsErrorValue} onRetry={() => refetchSessions()}>
          {null}
        </QueryState>
      ) : !sessionsLoading && sessions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          Lớp này chưa có buổi học nào. Hãy tạo lịch học trước khi điểm danh.
          <div className="mt-3">
            <Link href={`/teacher/classes/${classId}?tab=schedule`} className="font-medium text-primary-600 hover:underline dark:text-primary-400">
              Tạo lịch học cho lớp
            </Link>
          </div>
        </div>
      ) : (
        <>
          {stale.isStale && (
            <StaleDataNotice
              resourceLabel="dữ liệu điểm danh"
              message={
                attendancesStale
                  ? "Không làm mới được điểm danh của buổi này, đang hiện dữ liệu đã tải trước đó. Tạm khoá lưu để không ghi đè lên bản ghi chưa tải về."
                  : undefined
              }
              onRetry={stale.retry}
            />
          )}
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <Label className="flex-1 min-w-[240px]">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">
                Buổi học
              </span>
              <Select
                value={sessionId}
                onValueChange={(next) => {
                  if (next === sessionId) return;
                  if (hasChanges) {
                    setPendingSessionId(next);
                    return;
                  }
                  reset();
                  setSessionId(next);
                }}
              >
                <SelectTrigger aria-label="Buổi học" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-1.5rem)]">
                  {groups.past.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>Hôm nay và đã qua</SelectLabel>
                      {groups.past.map((s) => (
                        <SessionOption key={s.id} session={s} />
                      ))}
                    </SelectGroup>
                  )}
                  {groups.upcoming.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>Sắp tới (chưa điểm danh được)</SelectLabel>
                      {groups.upcoming.map((s) => (
                        <SessionOption key={s.id} session={s} />
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            </Label>

            <Button
              type="button"
              variant="outline"
              onClick={markAllPresent}
              disabled={readOnly || saving || rows.length === 0}
            >
              Đánh dấu tất cả có mặt
            </Button>

            <Button type="button" onClick={handleSave} disabled={readOnly || !hasChanges || saving}>
              {saving ? "Đang lưu…" : "Lưu điểm danh"}
            </Button>
          </div>

          {archived && (
            <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              Lớp đã lưu trữ: chỉ xem điểm danh. Hãy mở lại lớp ở trang quản lý lớp để điểm danh tiếp.
            </p>
          )}

          {/* Lớp lưu trữ đã có câu riêng ở trên (backend cũng đặt can_mark_attendance=false), không chồng thêm câu "chỉ xem". */}
          {viewOnly && !archived && (
            <p role="status" className="mb-4 rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-800">
              {access.note}. Bạn xem được danh sách nhưng không đánh dấu hay lưu được.
            </p>
          )}

          {notStarted && !viewOnly && selectedSession && (
            <p role="status" className="mb-4 rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-800">
              {ATTENDANCE_NOT_STARTED_NOTE}. Buổi học ngày {formatVnDateOnly(selectedSession.date)}
              {selectedSession.start_time ? ` bắt đầu lúc ${selectedSession.start_time.slice(0, 5)}` : ""}, bạn điểm danh
              được từ giờ học trở đi.
            </p>
          )}

          {selectedSession?.status === "cancelled" && (
            <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
              Buổi học này đã bị huỷ
              {selectedSession.cancel_reason
                ? `: ${selectedSession.cancel_reason}`
                : "."}
            </p>
          )}

          {loading ? (
            <div className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">
              Đang tải…
            </div>
          ) : rosterLoadFailed ? (
            <RosterLoadError error={studentsError ? studentsErrorValue : attendancesErrorValue} onRetry={retryRoster} />
          ) : (
            <>
              {/* Dưới md bảng 720px cắt nút trạng thái (Q3-21): dùng thẻ xếp dọc. */}
              <div className="md:hidden">
                <AttendanceCardList rows={rows} onStatusChange={setStatus} onNoteChange={setNote} disabled={readOnly || saving} />
              </div>
              <div className="hidden md:block">
                <AttendanceTable rows={rows} onStatusChange={setStatus} onNoteChange={setNote} disabled={readOnly || saving} />
              </div>
            </>
          )}
        </>
      )}
      <ConfirmDialog
        open={pendingSessionId !== null}
        onOpenChange={(next) => {
          if (!next) setPendingSessionId(null);
        }}
        title="Bỏ điểm danh chưa lưu?"
        description="Bạn đã đánh dấu điểm danh cho buổi này nhưng chưa lưu. Chuyển sang buổi khác sẽ mất các thay đổi đó."
        confirmLabel="Bỏ và chuyển buổi"
        cancelLabel="Ở lại buổi này"
        destructive
        onConfirm={() => {
          if (pendingSessionId === null) return;
          reset();
          setSessionId(pendingSessionId);
          setPendingSessionId(null);
        }}
      />
    </div>
  );
}
