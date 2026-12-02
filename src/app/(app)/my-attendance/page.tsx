"use client";

import { useMemo, useState } from "react";
import {
  AttendanceStats,
  summarizeAttendances,
} from "@/components/attendance/attendance-stats";
import { AttendanceWhen } from "@/components/attendance/attendance-when";
import { AttendanceStatusBadge } from "@/components/attendance/attendance-status-badge";
import { MyAttendanceCardList } from "@/components/attendance/my-attendance-card-list";
import { TodayCheckInPanel } from "@/components/attendance/today-check-in-panel";
import type { SessionAttendance } from "@/services/session.service";
import { QueryState } from "@/components/common/query-state";
import { RetryButton } from "@/components/common/retry-button";
import { useAllMyAttendances, useMyAttendances } from "@/hooks/queries/use-sessions";
import { PageHeader } from "@/components/common/page-header";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";

/** Backend ép page_size tối đa 50 (schedule_service.go GetMyAttendances) */
const PAGE_SIZE = 20;

/** `early_leave_minutes` có trong dto.SessionAttendanceResponseDTO nhưng type chung SessionAttendance chưa khai báo. */
function earlyLeaveMinutes(a: SessionAttendance): number {
  return (a as SessionAttendance & { early_leave_minutes?: number }).early_leave_minutes ?? 0;
}

export default function MyAttendancePage() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useMyAttendances({
    page,
    page_size: PAGE_SIZE,
  });
  // S3: thống kê đầu trang phải phủ TOÀN BỘ lịch sử, không chỉ 20 dòng của trang hiện tại.
  const {
    data: allAttendances,
    isLoading: isLoadingAll,
    isError: isErrorAll,
    refetch: refetchAll,
  } = useAllMyAttendances();
  // Q9-STU-01: chỉ coi là lỗi khi CHƯA có dữ liệu (refetch nền hỏng mà còn cache thì giữ danh sách đang xem).
  const showError = isError && !data;
  const showStatsError = isErrorAll && !allAttendances;
  // Q10 #148 H1: danh sách hoặc thống kê còn cache mà refetch nền lỗi thì giữ nguyên + MỘT thông báo "Thử lại".
  const stale = staleQueries([
    { isError, data, refetch },
    { isError: isErrorAll, data: allAttendances, refetch: refetchAll },
  ]);

  const attendances = useMemo(() => data?.attendances ?? [], [data]);
  const summary = useMemo(
    () => summarizeAttendances(allAttendances ?? []),
    [allAttendances]
  );

  // S5-14: cột "Lớp" / "Buổi" chỉ khi backend có trả tên lớp / tên buổi; backend cũ không có thì bảng giữ 4 cột như trước.
  // Tách hai cột (trước gộp "lớp · buổi" một ô nên tên dài bẻ 3 dòng): lớp một dòng, buổi tối đa hai dòng.
  const showClassColumn = attendances.some((a) => !!a.class_name?.trim());
  const showSessionColumn = attendances.some((a) => !!a.session_title?.trim());

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <PageHeader title="Chuyên cần" description="Lịch sử điểm danh các buổi học của bạn." />

      {stale.isStale && <StaleDataNotice resourceLabel="lịch sử điểm danh" onRetry={stale.retry} />}

      {/* G26: nút tự check-in/check-out cho buổi học hôm nay (đọc trạng thái vào/ra từ toàn bộ lịch sử). */}
      <TodayCheckInPanel attendances={allAttendances} />

      {isLoading ? (
        <div className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">
          Đang tải…
        </div>
      ) : showError ? (
        // Q9-STU-01: API lỗi không được đọc thành "Chưa có buổi học nào được điểm danh" (như dữ liệu rỗng thật).
        // L1: lỗi ở trang 2+ không có dữ liệu để tính tổng trang, nên giữ nút "Trước" để người dùng quay lại.
        <>
          <QueryState isError error={error} onRetry={() => refetch()}>
            {null}
          </QueryState>
          {page > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-gray-50"
              >
                Trước
              </button>
              <span className="text-muted-foreground">Trang {page}</span>
            </div>
          )}
        </>
      ) : attendances.length === 0 ? (
        <div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          Chưa có buổi học nào được điểm danh.
        </div>
      ) : (
        <>
          {/* S3: số liệu tính trên TOÀN BỘ lịch sử (không phải chỉ trang đang xem). */}
          {showStatsError ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50/50 px-4 py-3 text-sm text-red-700">
              Không thể tải thống kê toàn bộ lịch sử.{" "}
              <RetryButton asLink onRetry={() => refetchAll()} className="font-medium underline disabled:opacity-60" />
            </p>
          ) : (
            <AttendanceStats summary={summary} />
          )}
          {isLoadingAll && (
            <p className="mt-2 text-xs text-muted-foreground">
              Đang tổng hợp toàn bộ lịch sử…
            </p>
          )}

          <div className="mt-5 md:hidden">
            <MyAttendanceCardList attendances={attendances} />
          </div>
          <div className="mt-5 hidden overflow-x-auto rounded-lg border border-border md:block" data-testid="my-attendance-table">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  {showClassColumn && <th className="whitespace-nowrap px-4 py-3 font-medium">Lớp</th>}
                  {showSessionColumn && <th className="px-4 py-3 font-medium">Buổi</th>}
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Thời gian</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Trễ</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Về sớm</th>
                  <th className="whitespace-nowrap px-4 py-3 font-medium">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {attendances.map((a) => (
                  <tr key={a.id} className="hover:bg-gray-50/60">
                    {showClassColumn && (
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">{a.class_name?.trim() || "—"}</td>
                    )}
                    {showSessionColumn && (
                      <td className="max-w-xs px-4 py-3 text-foreground/85">
                        <span className="line-clamp-2" title={a.session_title?.trim() || undefined}>
                          {a.session_title?.trim() || "—"}
                        </span>
                      </td>
                    )}
                    {/* S11: formatter chung (giờ VN, bỏ giây); F-18: ngày trước, giờ sau; S7-01: giờ của BUỔI học. */}
                    <td className="whitespace-nowrap px-4 py-3 text-foreground/85">
                      <AttendanceWhen attendance={a} />
                    </td>
                    <td className="px-4 py-3">
                      <AttendanceStatusBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {a.late_minutes ? `${a.late_minutes}′` : "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {earlyLeaveMinutes(a) ? `${earlyLeaveMinutes(a)}′` : "—"}
                    </td>
                    <td className="max-w-[16rem] px-4 py-3 text-muted-foreground">
                      <span className="line-clamp-2" title={a.note || undefined}>{a.note || "—"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-muted/50 disabled:opacity-50"
              >
                Trước
              </button>
              <span className="text-muted-foreground">
                Trang {page}/{totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-muted/50 disabled:opacity-50"
              >
                Sau
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
