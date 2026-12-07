"use client";

/**
 * Tổng quan con trên `/home` của phụ huynh — QA 260927 P1: trước đây `/home`
 * render nguyên dashboard học sinh cho cả phụ huynh (0 khoá, 0% tiến độ...),
 * 0 đường dẫn nào tới thông tin con — vi phạm mục tiêu brief "phụ huynh hiểu
 * con học thế nào trong ≤2 lần bấm". Dữ liệu lấy từ API phụ huynh ĐANG CÓ
 * (`parent-dashboard.service.ts` — đã tồn tại đầy đủ, chỉ chưa có UI dùng).
 */

import { SafeImage } from "@/components/ui/safe-image";
import Link from "next/link";
import {
  Users, ChevronRight, Flame, GraduationCap, BookOpen, Clock,
  ClipboardList, CalendarCheck,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useChildren } from "@/hooks/queries/use-auth";
import {
  useChildOverview,
  useChildAssignments,
  useChildAttendance,
} from "@/hooks/queries/use-parent-dashboard";
import type { Child } from "@/services/auth.service";
import { inProgressCourseCount } from "./child-stats";
import { CHILD_ASSIGNMENT_STATE_LABEL, childAssignmentState, splitAssignmentsByDeadline } from "./child-assignments";
import { ChildAttendanceStatus } from "./child-attendance-status";
import { formatStudyMinutes } from "@/lib/format-study-time";
import { formatVnDate } from "@/lib/vn-datetime";
import { getInitials } from "@/lib/initials";
import { ChildSectionError } from "./child-section-error";
import { ChildPermissionDeniedNote, isChildPermissionDenied } from "./child-permission-denied-note";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";
import { ListSkeleton, SectionSkeleton, StatCardsSkeleton } from "@/components/ui/page-skeletons";

function StatPill({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2">
      <Icon className="h-4 w-4 text-primary-600 shrink-0 dark:text-primary-400" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground truncate">{value}</p>
        <p className="text-[11px] text-muted-foreground truncate">{label}</p>
      </div>
    </div>
  );
}

/** Một thẻ tổng quan cho MỘT con — tự gọi hook riêng (đúng Rules of Hooks vì mỗi instance là 1 lần gọi component). */
function ParentChildOverviewCard({ child }: { child: Child }) {
  const displayName = child.full_name || child.username;
  const { data: overview, isLoading: loadingOverview, isError: overviewError, refetch: refetchOverview } = useChildOverview(child.id);
  const { data: assignmentsData, isLoading: loadingAssignments, isError: assignmentsError, error: assignmentsErr, refetch: refetchAssignments } = useChildAssignments(child.id, 1, 20);
  const { data: attendanceData, isLoading: loadingAttendance, isError: attendanceError, error: attendanceErr, refetch: refetchAttendance } = useChildAttendance(child.id, 1, 3);

  // Bài tập sắp hạn (hạn >= hiện tại, gần nhất trước) tách khỏi bài đã quá hạn (P-02, QA3 261104). Bài con đã
  // nộp không bao giờ tính quá hạn (QA-B-23), cùng quy tắc với tab Tổng quan và tab Bài tập.
  const { upcoming, overdue, retry } = splitAssignmentsByDeadline(assignmentsData?.assignments ?? []);
  const upcomingAssignments = upcoming.slice(0, 3);
  const overdueAssignments = overdue.slice(0, 3);
  // N-04 (QA4 261123): bài đã nộp nhưng chưa xong, hạn đã qua: trước đây không nằm trong nhóm nào. Tiêu đề
  // "Cần chú ý" vì nhóm có cả bài lỗi chấm (con không phải làm lại).
  const retryAssignments = retry.slice(0, 3);

  const recentAttendance = attendanceData?.records ?? [];
  // Q10 #148 H1/M3: một thẻ = MỘT thông báo "Thử lại" cho cả ba nguồn khi refetch lỗi mà còn dữ liệu cache.
  const stale = staleQueries([
    { isError: overviewError, data: overview, refetch: refetchOverview },
    // "Con tắt quyền xem" không phải dữ liệu cũ cần thử lại: ô tương ứng tự nói rõ lý do.
    { isError: assignmentsError && !isChildPermissionDenied(assignmentsErr), data: assignmentsData, refetch: refetchAssignments },
    { isError: attendanceError && !isChildPermissionDenied(attendanceErr), data: attendanceData, refetch: refetchAttendance },
  ]);

  return (
    <Card className="p-5 bg-card border border-border">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3 min-w-0">
          {child.avatar_url ? (
            <SafeImage src={child.avatar_url} alt={displayName} width={44} height={44} className="rounded-full object-cover shrink-0" />
          ) : (
            <div className="w-11 h-11 rounded-full bg-primary-100 flex items-center justify-center shrink-0">
              <span className="text-base font-semibold text-primary-700">{getInitials(displayName)}</span>
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground truncate">{displayName}</h2>
            <p className="text-xs text-muted-foreground">Con của tôi</p>
          </div>
        </div>
        <Link href={`/parent/children/${child.id}`}>
          <Button variant="outline" size="sm" className="shrink-0">
            Xem chi tiết <ChevronRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </Link>
      </div>

      {stale.isStale && <StaleDataNotice resourceLabel={`dữ liệu của ${displayName}`} onRetry={stale.retry} />}

      {loadingOverview ? (
        <StatCardsSkeleton count={4} className="mb-4 grid-cols-2 sm:grid-cols-4 lg:grid-cols-4" />
      ) : overview ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          <StatPill icon={BookOpen} label="Đang học" value={inProgressCourseCount(overview)} />
          <StatPill icon={GraduationCap} label="Hoàn thành" value={overview.completed_courses} />
          <StatPill icon={Clock} label="Thời gian học" value={formatStudyMinutes(overview.total_study_minutes)} />
          <StatPill icon={Flame} label="Chuỗi ngày học" value={overview.current_streak} />
        </div>
      ) : overviewError ? (
        // Q8-PG-05 (quyết định: mỗi widget một lỗi riêng): lỗi tải không phải "chưa có dữ liệu".
        <div className="mb-4"><ChildSectionError compact label="tổng quan" onRetry={() => refetchOverview()} /></div>
      ) : (
        <p className="text-sm text-muted-foreground mb-4">Chưa có dữ liệu tổng quan.</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border">
        {/* Bài tập sắp hạn */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <ClipboardList className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-semibold text-foreground/85 uppercase tracking-wide">Bài tập sắp hạn</h3>
          </div>
          {loadingAssignments ? (
            <ListSkeleton rows={2} withAvatar={false} />
          ) : isChildPermissionDenied(assignmentsErr) ? (
            <ChildPermissionDeniedNote compact permission="progress" />
          ) : assignmentsError && !assignmentsData ? (
            <ChildSectionError compact label="bài tập" onRetry={() => refetchAssignments()} />
          ) : upcomingAssignments.length === 0 ? (
            <p className="text-xs text-muted-foreground">Không có bài tập nào sắp tới hạn.</p>
          ) : (
            <ul className="space-y-1.5">
              {upcomingAssignments.map((a) => (
                <li key={a.id} className="text-xs text-muted-foreground flex items-center justify-between gap-2">
                  <span className="truncate">{a.title}</span>
                  <span className="text-muted-foreground shrink-0">
                    {a.due_date ? formatVnDate(a.due_date) : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {!loadingAssignments && overdueAssignments.length > 0 && (
            <div className="mt-3" data-testid="overdue-assignments">
              <p className="text-xs font-semibold text-red-600 mb-1.5 dark:text-red-400">Quá hạn ({overdue.length})</p>
              <ul className="space-y-1.5">
                {overdueAssignments.map((a) => (
                  <li key={a.id} className="text-xs text-muted-foreground flex items-center justify-between gap-2">
                    <span className="truncate">{a.title}</span>
                    <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-red-600">
                      Chưa nộp, hạn {formatVnDate(a.due_date)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!loadingAssignments && retryAssignments.length > 0 && (
            <div className="mt-3" data-testid="retry-assignments">
              <p className="text-xs font-semibold text-amber-700 mb-1.5">Cần chú ý ({retry.length})</p>
              <ul className="space-y-1.5">
                {retryAssignments.map((a) => (
                  <li key={a.id} className="text-xs text-muted-foreground flex items-center justify-between gap-2">
                    <span className="truncate">{a.title}</span>
                    <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
                      {CHILD_ASSIGNMENT_STATE_LABEL[childAssignmentState(a)]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Điểm danh gần đây */}
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <CalendarCheck className="h-4 w-4 text-emerald-500" />
            <h3 className="text-xs font-semibold text-foreground/85 uppercase tracking-wide">Điểm danh gần đây</h3>
          </div>
          {loadingAttendance ? (
            <ListSkeleton rows={2} withAvatar={false} />
          ) : isChildPermissionDenied(attendanceErr) ? (
            <ChildPermissionDeniedNote compact permission="attendance" />
          ) : attendanceError && !attendanceData ? (
            <ChildSectionError compact label="điểm danh" onRetry={() => refetchAttendance()} />
          ) : recentAttendance.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có dữ liệu điểm danh.</p>
          ) : (
            <ul className="space-y-1.5">
              {recentAttendance.map((r) => (
                <li key={r.id} className="text-xs text-muted-foreground flex items-center justify-between gap-2">
                  <span className="truncate">{r.class_name} — buổi {r.session_number}</span>
                  <ChildAttendanceStatus status={r.status} className="shrink-0" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

export function ParentHomeOverview() {
  const { data: childrenData, isLoading } = useChildren();
  const children = childrenData?.children ?? [];

  return (
    <div className="bg-background">
      <div className="page-shell page-shell-wide space-y-5">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-foreground">Con của tôi</h1>
          <p className="text-sm text-muted-foreground mt-1">Tổng quan tiến độ học tập, bài tập và điểm danh của con.</p>
        </div>

        {isLoading ? (
          <SectionSkeleton kind="list" count={2} label="Đang tải danh sách con" />
        ) : children.length === 0 ? (
          <Card className="p-10 text-center bg-card border border-border">
            <Users className="h-10 w-10 mx-auto mb-3 text-gray-300" />
            <p className="text-foreground font-medium mb-1">Chưa liên kết với con nào</p>
            <p className="text-muted-foreground text-sm mb-4">
              Vào &quot;Con của tôi&quot; để gửi yêu cầu liên kết theo email của con (con cần xác nhận),
              hoặc chấp nhận lời mời con đã gửi cho bạn.
            </p>
            <Link href="/settings/family">
              <Button variant="outline" size="sm">
                Đi tới &quot;Con của tôi&quot; <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-4">
            {children.map((child) => (
              <ParentChildOverviewCard key={child.id} child={child} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
