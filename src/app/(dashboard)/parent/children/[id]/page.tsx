"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { SafeImage } from "@/components/ui/safe-image";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  School,
  Calendar,
  CalendarX,
  CheckCircle,
  Clock,
  Flame,
  GraduationCap,
  MessageSquareText,
  Trophy,
  Users,
  Video,
  Wallet,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import WeekCalendarGrid, { type ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import ScheduleEventDetailDialog from "@/components/schedule/schedule-event-detail-dialog";
import { timetableEntriesToEvents, visibleDateRange } from "@/lib/teacher-schedule-events";
import { PersonalEventDialog } from "@/components/schedule/personal-event-dialog";
import { usePersonalScheduleEvents } from "@/hooks/queries/use-personal-schedule-events";
import { isPersonalScheduleEvent } from "@/lib/personal-event-schedule";
import type { PersonalEvent } from "@/services/personal-event.service";
import {
  useChildOverview,
  useChildCourses,
  useChildGrades,
  useChildTimetable,
  useChildAttendance,
  useChildAssignments,
} from "@/hooks/queries/use-parent-dashboard";
import type { TimetableEntry } from "@/services/parent-dashboard.service";
import { ChildCoursesTab } from "@/components/parent/child-courses-tab";
import { ChildOverviewTab } from "@/components/parent/child-overview-tab";
import { ChildAssignmentsSection } from "@/components/parent/child-assignments-section";
import { ChildAnalyticsTab } from "@/components/parent/child-analytics-tab";
import { ChildClassesTab } from "@/components/parent/child-classes-tab";
import { ChildAttendanceTab } from "@/components/parent/child-attendance-tab";
import { ChildTuitionTab } from "@/components/parent/child-tuition-tab";
import { ChildAbsenceTab } from "@/components/parent/child-absence-tab";
import { ChildRecordingsTab } from "@/components/parent/child-recordings-tab";
import { SessionEvaluationPanel } from "@/components/evaluations/session-evaluation-panel";
import { assignmentTypeLabel, difficultyLabel, gradeTypeLabel, roomLabel } from "@/lib/display-labels";
import { formatStudyMinutes } from "@/lib/format-study-time";
import { ApiError } from "@/lib/errors";
import { ResourceLoadError } from "@/components/common/resource-unavailable";
import { formatVnDate } from "@/lib/vn-datetime";
import { getInitials } from "@/lib/initials";
import { ChildSectionError } from "@/components/parent/child-section-error";
import { ChildPermissionDeniedNote, isChildPermissionDenied } from "@/components/parent/child-permission-denied-note";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";
import { formatScoreOutOf } from "@/lib/format-score-vi";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";

type TabType =
  | "overview"
  | "analytics"
  | "courses"
  | "classes"
  | "grades"
  | "schedule"
  | "attendance"
  | "assignments"
  | "tuition"
  | "absence"
  | "recordings"
  | "evaluations";

const TABS: { id: TabType; label: string; icon: React.ElementType }[] = [
  { id: "overview", label: "Tổng quan", icon: Users },
  { id: "analytics", label: "Phân tích", icon: BarChart3 },
  { id: "courses", label: "Khoá học", icon: BookOpen },
  { id: "classes", label: "Lớp học", icon: School },
  { id: "grades", label: "Điểm số", icon: GraduationCap },
  { id: "schedule", label: "Lịch học", icon: Calendar },
  { id: "attendance", label: "Điểm danh", icon: CheckCircle },
  { id: "assignments", label: "Bài tập", icon: Trophy },
  // Discord #8 / #6 (backend #164): trả hộ đơn của con, xin phép vắng một buổi học.
  { id: "tuition", label: "Học phí", icon: Wallet },
  { id: "absence", label: "Xin phép vắng", icon: CalendarX },
  // Xem lại bản ghi các buổi live đã kết thúc của lớp con đang học (chỉ đọc).
  { id: "recordings", label: "Bản ghi buổi học", icon: Video },
  // Nhận xét sau buổi học của con (đích của thông báo child_session_evaluated); cần quyền xem tiến độ.
  { id: "evaluations", label: "Nhận xét buổi học", icon: MessageSquareText },
];

/** QA-B-26: "90.0%" thừa ".0", và dùng dấu phẩy thập phân kiểu Việt ("87,5%"). */
function formatPercent(value: number): string {
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

function formatGradedAt(value: string | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : formatVnDate(d);
}

function ScheduleGrid({ entries }: { entries: TimetableEntry[] }) {
  const [detail, setDetail] = useState<ScheduleEvent | null>(null);
  const [range, setRange] = useState<{ from: string; to: string }>();
  const [personalEvent, setPersonalEvent] = useState<PersonalEvent | null>(null);
  // Phụ huynh không có lịch riêng: việc riêng của chính họ (vd. "nhắc tôi ...") hiện cạnh lịch học của con, màu khác.
  const { events: personalEvents, find: findPersonal } = usePersonalScheduleEvents(range);
  const childEvents = useMemo(() => timetableEntriesToEvents(entries, { audience: "family" }), [entries]);
  const events = useMemo(() => [...childEvents, ...personalEvents], [childEvents, personalEvents]);
  const handleRange = useCallback((start: Date, end: Date) => {
    const next = visibleDateRange(start, end);
    setRange((current) => (current?.from === next.from && current?.to === next.to ? current : next));
  }, []);
  return <>
    <WeekCalendarGrid
      events={events}
      onEventClick={(event) => (isPersonalScheduleEvent(event) ? setPersonalEvent(findPersonal(event) ?? null) : setDetail(event))}
      onRangeChange={handleRange}
      railLabel="Lịch học của con"
      headingLevel="h2"
    />
    <PersonalEventDialog open={!!personalEvent} onOpenChange={(open) => { if (!open) setPersonalEvent(null); }} event={personalEvent} />
    <ScheduleEventDetailDialog event={detail} open={!!detail} onOpenChange={open => { if (!open) setDetail(null); }} />
  </>;
}

/** Lỗi "con này không có/không xem được" (khác sự cố tải tạm thời). Xem Q7-PG-03. */
function isChildNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 400 || error.status === 403 || error.status === 404);
}

export default function ChildDetailPage() {
  const params = useParams();
  const router = useRouter();
  const childId = params.id as string;
  const [activeTab, setActiveTab] = useState<TabType>("overview");
  // QA-B-24: trước đây chỉ `?tab=schedule` được đọc, tải lại trang ở tab khác là về Tổng quan. Mọi tab đều
  // đọc/ghi `?tab=`; ghi bằng history.replaceState để không thêm một mục lịch sử cho mỗi lần đổi tab.
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (TABS.some((t) => t.id === tab)) setActiveTab(tab as TabType);
  }, []);
  const selectTab = (tab: TabType) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (tab === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(window.history.state, "", url.toString());
  };

  const { data: overview, isLoading: loadingOverview, error: overviewError, refetch: refetchOverview } = useChildOverview(childId);
  // PG-L2: chỉ chạy các query còn lại SAU khi overview xác nhận đây là con của phụ huynh. Id lạ thì overview
  // 403 và trước đây 5 query kia vẫn bắn song song (6 × 403). Id rỗng làm hook tự tắt qua `enabled: !!childId`.
  const dataChildId = overview ? childId : "";
  const { data: coursesData, isLoading: loadingCourses, isPending: pendingCourses, isError: coursesError, error: coursesErr, refetch: refetchCourses } = useChildCourses(dataChildId);
  const { data: gradesData, isLoading: loadingGrades, isError: gradesError, error: gradesErr, refetch: refetchGrades } = useChildGrades(activeTab === "grades" ? dataChildId : "");
  const { data: timetableData, isLoading: loadingTimetable, isError: timetableError, error: timetableErr, refetch: refetchTimetable } = useChildTimetable(activeTab === "schedule" ? dataChildId : "");
  const { data: attendanceData, isPending: pendingAttendance } = useChildAttendance(dataChildId);
  const { data: assignmentsData, isPending: pendingAssignments, isError: assignmentsError, error: assignmentsErr, refetch: refetchAssignments } = useChildAssignments(dataChildId);
  const stale = staleQueries([
    { isError: !!overviewError, data: overview, refetch: refetchOverview },
    // "Con tắt quyền xem" không phải dữ liệu cũ cần thử lại: tab tương ứng tự nói rõ lý do.
    { isError: coursesError && !isChildPermissionDenied(coursesErr), data: coursesData, refetch: refetchCourses },
    { isError: gradesError && !isChildPermissionDenied(gradesErr), data: gradesData, refetch: refetchGrades },
    { isError: timetableError && !isChildPermissionDenied(timetableErr), data: timetableData, refetch: refetchTimetable },
    { isError: assignmentsError && !isChildPermissionDenied(assignmentsErr), data: assignmentsData, refetch: refetchAssignments },
  ]);

  if (loadingOverview) {
    return (
      <PageSkeleton kind="detail" withStats label="Đang tải thông tin học sinh" className="p-0 md:p-0" />
    );
  }

  // Q7-PG-03 (C17): chỉ 400 (id sai định dạng), 403 (không liên kết, `ERR_CHILD_NOT_LINKED`) và 404 là "không tìm thấy".
  // Lỗi khác (5xx `ERR_INTERNAL`, mất mạng) là sự cố tạm: hiện "Thử lại", không nói "không tìm thấy" như thể con không tồn tại.
  // Backend cũ trả 403 cho MỌI lỗi nên vẫn rơi về "không tìm thấy" như trước.
  if (!overview && overviewError && !isChildNotFoundError(overviewError)) {
    return <ResourceLoadError resourceLabel="thông tin học sinh" onRetry={() => refetchOverview()} />;
  }

  if (!overview) {
    return (
      <div className="text-center py-12">
        <h1 className="text-base font-normal text-muted-foreground">Không tìm thấy thông tin học sinh</h1>
        <Button variant="link" onClick={() => router.back()} className="mt-4">
          Quay lại
        </Button>
      </div>
    );
  }

  const displayName = overview.full_name || overview.username;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Q10 #148 H1/M3: bất kỳ nguồn nào refetch lỗi mà còn dữ liệu cache thì giữ trang + MỘT thông báo "Thử lại". */}
      {stale.isStale && <StaleDataNotice resourceLabel="dữ liệu của con" onRetry={stale.retry} />}
      {/* Header */}
      <div className="mb-6">
        <Link
          href="/settings/family"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary-600 mb-4 dark:hover:text-primary-400"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại
        </Link>

        <div className="flex items-center gap-4">
          {overview.avatar_url ? (
            <SafeImage
              src={overview.avatar_url}
              alt={displayName}
              width={64}
              height={64}
              className="rounded-full object-cover"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-primary-100 flex items-center justify-center">
              <span className="text-2xl font-bold text-primary-700">
                {getInitials(displayName)}
              </span>
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold text-foreground">{displayName}</h1>

            {/* E4: `relationship` là quan hệ của NGƯỜI XEM với con (parent/guardian/...), gắn
                "Phụ huynh" dưới tên con đọc như thể con là phụ huynh. Nhãn đúng: "Con của bạn". */}
            <Badge className="inline-block mt-1 px-2 py-0.5 text-xs font-medium bg-primary-100 text-primary-700 rounded-full dark:bg-primary-500/15 dark:text-primary-300">
              Con của bạn
            </Badge>
          </div>
        </div>
      </div>

      {/* Stats Cards. Q7-PG-07: ở tab Lịch học ẩn đi: bốn thẻ này đẩy lịch xuống y~570 nên các buổi 19:00 nằm ngoài
          màn 1280x800 (chỉ thấy các hàng trống 15:00-18:00); các tab khác vẫn hiện. */}
      {activeTab !== "schedule" && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-card rounded-2xl p-4 shadow-card border">
            <div className="flex items-center gap-2 text-orange-700 mb-2">
              <Flame className="w-5 h-5" />
              <span className="text-sm font-medium">Chuỗi ngày học</span>
            </div>
            <p className="text-2xl font-bold">{overview.current_streak} ngày</p>
          </div>
          <div className="bg-card rounded-2xl p-4 shadow-card border">
            <div className="flex items-center gap-2 text-purple-700 mb-2">
              <Trophy className="w-5 h-5" />
              <span className="text-sm font-medium">Tổng XP</span>
            </div>
            {/* QA-B-26: toLocaleString() không truyền locale ra "1,850" trên máy tiếng Anh; app dùng dấu chấm. */}
            <p className="text-2xl font-bold">{overview.total_xp.toLocaleString("vi-VN")}</p>
          </div>
          <div className="bg-card rounded-2xl p-4 shadow-card border">
            <div className="flex items-center gap-2 text-blue-700 mb-2">
              <BookOpen className="w-5 h-5" />
              <span className="text-sm font-medium">Khoá học</span>
            </div>
            <p className="text-2xl font-bold">
              {overview.completed_courses}/{overview.enrolled_courses}
            </p>
            <p className="text-xs text-muted-foreground">hoàn thành</p>
          </div>
          <div className="bg-card rounded-2xl p-4 shadow-card border">
            <div className="flex items-center gap-2 text-green-700 mb-2">
              <Clock className="w-5 h-5" />
              <span className="text-sm font-medium">Thời gian học</span>
            </div>
            <p className="text-2xl font-bold">{formatStudyMinutes(overview.total_study_minutes)}</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-card rounded-2xl shadow-card border overflow-hidden">
        {/* E6: 390px chỉ thấy 3/6 tab và không có dấu hiệu cuộn: mobile cho tab xuống dòng để thấy đủ, từ sm trở lên giữ
            một hàng như cũ. Lưới 4 cột cố định từng làm nhãn dài ("Xin phép vắng", "Bản ghi buổi học") tràn ô và dính
            vào nhau, nên mobile dùng flex-wrap: mỗi tab rộng theo nhãn của nó. */}
        <Tabs value={activeTab} onValueChange={(value) => selectTab(value as typeof activeTab)}>
          <TabsList
            className="h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b bg-transparent p-2 text-foreground dark:border-gray-800 sm:flex-nowrap sm:gap-0 sm:overflow-x-auto sm:p-0"
          >
            {TABS.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className={cn(
                  "shrink-0 gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground shadow-none hover:bg-gray-50 hover:text-foreground dark:text-gray-400 dark:hover:bg-gray-900 sm:justify-start sm:gap-2 sm:rounded-none sm:px-4 sm:py-3 sm:text-sm",
                  "data-[state=active]:border-b-2 data-[state=active]:border-primary-600 data-[state=active]:bg-primary-50 data-[state=active]:text-primary-600 data-[state=active]:shadow-none dark:data-[state=active]:bg-primary-950/30 dark:data-[state=active]:text-primary-400"
                )}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="p-4">
          {/* Overview Tab */}
          {activeTab === "overview" && (
            <ChildOverviewTab
              overview={overview}
              courses={coursesData?.courses ?? []}
              assignments={assignmentsData?.assignments ?? []}
              attendance={attendanceData?.records ?? []}
              loading={{ courses: pendingCourses, assignments: pendingAssignments, attendance: pendingAttendance }}
            />
          )}

          {/* Courses Tab */}
          {activeTab === "courses" && (
            <ChildCoursesTab
              courses={coursesData?.courses}
              isLoading={loadingCourses}
              isError={coursesError}
              error={coursesErr}
              onRetry={() => refetchCourses()}
              showStaleNotice={false}
            />
          )}

          {/* Grades Tab */}
          {activeTab === "grades" && (
            <div>
              {loadingGrades ? (
                <SectionSkeleton kind="table" label="Đang tải điểm số" />
              ) : isChildPermissionDenied(gradesErr) ? (
                <ChildPermissionDeniedNote permission="grades" />
              ) : gradesError && !gradesData ? (
                <ChildSectionError label="điểm số" onRetry={() => refetchGrades()} />
              ) : gradesData?.grades.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Chưa có điểm nào</p>
              ) : (
                <>
                  {/* P-06 (QA3 261104): dưới 640px bảng 6 cột bị cắt "Điểm / % / Chấm bởi" sau thanh cuộn ngang
                      không có dấu hiệu; dùng danh sách thẻ, mỗi điểm một thẻ đọc hết. */}
                  <ul className="space-y-2 sm:hidden" data-testid="grades-cards">
                    {gradesData?.grades.map((grade) => (
                      <li key={grade.id} className="rounded-xl border border-border bg-card p-3 text-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">{grade.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {grade.class_name} · {gradeTypeLabel(grade.grade_type)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-medium text-foreground">
                              {formatScoreOutOf(grade.score, grade.max_score)}
                            </p>
                            <p
                              className={cn(
                                "text-xs font-medium",
                                grade.percentage >= 80
                                  ? "text-green-700"
                                  : grade.percentage >= 50
                                    ? "text-yellow-700"
                                    : "text-red-600"
                              )}
                            >
                              {formatPercent(grade.percentage)}
                            </p>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Chấm bởi: {grade.graded_by_name || "—"} · Ngày chấm {formatGradedAt(grade.graded_at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="hidden overflow-x-auto sm:block">
                    <Table className="w-full text-sm">
                      <TableHeader className="bg-muted/50">
                        <TableRow>
                          <TableHead className="h-auto px-4 py-2 text-left font-medium text-muted-foreground">Lớp</TableHead>
                          <TableHead className="h-auto px-4 py-2 text-left font-medium text-muted-foreground">Loại</TableHead>
                          <TableHead className="h-auto px-4 py-2 text-left font-medium text-muted-foreground">Tiêu đề</TableHead>
                          <TableHead className="h-auto px-4 py-2 text-right font-medium text-muted-foreground">Điểm</TableHead>
                          <TableHead className="h-auto px-4 py-2 text-right font-medium text-muted-foreground">%</TableHead>
                          <TableHead className="h-auto px-4 py-2 text-left font-medium text-muted-foreground">Chấm bởi</TableHead>
                          <TableHead className="h-auto px-4 py-2 text-left font-medium text-muted-foreground">Ngày chấm</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {gradesData?.grades.map((grade) => (
                          <TableRow key={grade.id} className="hover:bg-muted/50">
                            <TableCell className="px-4 py-2">{grade.class_name}</TableCell>
                            <TableCell className="px-4 py-2">{gradeTypeLabel(grade.grade_type)}</TableCell>
                            <TableCell className="px-4 py-2">{grade.title}</TableCell>
                            <TableCell className="px-4 py-2 text-right">
                              {formatScoreOutOf(grade.score, grade.max_score)}
                            </TableCell>
                            <TableCell className="px-4 py-2 text-right font-medium">
                              <span
                                className={cn(
                                  grade.percentage >= 80
                                    ? "text-green-700"
                                    : grade.percentage >= 50
                                      ? "text-yellow-700"
                                      : "text-red-600"
                                )}
                              >
                                {formatPercent(grade.percentage)}
                              </span>
                            </TableCell>
                            <TableCell className="px-4 py-2 text-muted-foreground">{grade.graded_by_name || "—"}</TableCell>
                            <TableCell className="px-4 py-2 text-muted-foreground">{formatGradedAt(grade.graded_at)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Schedule Tab */}
          {activeTab === "schedule" && (
            <div>
              {loadingTimetable ? (
                <SectionSkeleton kind="table" label="Đang tải lịch học" />
              ) : isChildPermissionDenied(timetableErr) ? (
                // Backend ẩn thời khoá biểu tuần theo quyền chuyên cần (GET /timetable).
                <ChildPermissionDeniedNote
                  permission="attendance"
                  text="Con chưa cấp quyền xem điểm danh và chuyên cần nên thời khoá biểu chưa hiện"
                />
              ) : timetableError && !timetableData ? (
                <ChildSectionError label="lịch học" onRetry={() => refetchTimetable()} />
              ) : (
                <ScheduleGrid entries={timetableData?.entries || []} />
              )}
            </div>
          )}

          {/* Attendance Tab */}
          {activeTab === "attendance" && <ChildAttendanceTab childId={dataChildId} />}

          {/* Assignments Tab: lọc theo trạng thái + mở chi tiết (G8). Bộ lọc "Tất cả" dùng chung cache với tab Tổng quan. */}
          {activeTab === "assignments" && (
            <ChildAssignmentsSection childId={dataChildId} canViewGrades={overview.can_view_grades} />
          )}

          {/* G6/G7/G8: xu hướng, mức tập trung, báo cáo nhận xét, khoá gợi ý. Cả nhóm route cần quyền xem tiến độ. */}
          {activeTab === "analytics" &&
            (overview.can_view_progress ? (
              <ChildAnalyticsTab
                childId={dataChildId}
                canViewGrades={overview.can_view_grades}
                canViewAttendance={overview.can_view_attendance}
              />
            ) : (
              <ChildPermissionDeniedNote permission="progress" />
            ))}

          {/* Quyền thanh toán (`can_make_payments`) backend kiểm, 403 ERR_CHILD_PERMISSION_DENIED -> tab tự báo rõ. */}
          {activeTab === "tuition" && <ChildTuitionTab childId={dataChildId} childName={displayName} />}
          {activeTab === "absence" && <ChildAbsenceTab childId={dataChildId} />}
          {activeTab === "recordings" && <ChildRecordingsTab childId={dataChildId} />}
          {activeTab === "evaluations" &&
            (overview.can_view_progress ? (
              <SessionEvaluationPanel
                scope={{ kind: "parent", childId: dataChildId }}
                emptyText="Chưa có nhận xét sau buổi học nào của con."
              />
            ) : (
              <ChildPermissionDeniedNote permission="progress" />
            ))}

          {activeTab === "classes" &&
            (overview.can_view_progress ? (
              <ChildClassesTab
                childId={dataChildId}
                canViewGrades={overview.can_view_grades}
                canViewAttendance={overview.can_view_attendance}
              />
            ) : (
              <ChildPermissionDeniedNote permission="progress" />
            ))}
        </div>
      </div>
    </div>
  );
}
