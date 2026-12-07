"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { QueryState } from "@/components/common/query-state";
import { NotFoundError } from "@/lib/errors";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClassManageConfirmDialogs, type PendingRemoval } from "@/components/classes/class-manage-confirm-dialogs";
import { ClassScheduleSection } from "@/components/classes/class-schedule-section";
import { ClassInfoEditDialog } from "@/components/classes/class-info-edit-dialog";
import { ClassHeaderActions } from "@/components/classes/class-header-actions";
import { ClassOverviewTab, ClassStatStrip, summarizeSessions } from "@/components/classes/class-overview-tab";
import { ClassPersonPickerDialog } from "@/components/classes/class-person-picker-dialog";
import { ClassStudentsTab } from "@/components/classes/class-students-tab";
import { ClassTeachersTab } from "@/components/classes/class-teachers-tab";
import { ClassAssignTeacherRoleField, defaultAssignRole } from "@/components/classes/class-assign-teacher-role-field";
import { ClassSourceBadge } from "@/components/classes/class-source-badge";
import { TeacherPageHeader } from "@/components/teacher/teacher-page-header";
import { useAssignmentsByClass } from "@/hooks/queries/use-assignments";
import { useTeacherAbsenceRequests } from "@/hooks/queries/use-absence-requests";
import { useMyCourses } from "@/hooks/queries/use-courses";
import { useAllClassSessions } from "@/hooks/queries/use-sessions";
import {
  useClassById,
  useClassManageActions,
  useClassStudentsById,
  useClassTeachersById,
} from "@/hooks/queries/use-class-manage";
import { getClassDisplayBadge, isClassArchived } from "@/lib/class-status";
import { formatVnDate } from "@/lib/vn-datetime";
import { classService, type TeacherClassRole } from "@/services/class.service";

export type ClassPanelTab = "overview" | "students" | "schedule" | "assignments" | "recordings" | "teachers";
const PANEL_TABS: readonly ClassPanelTab[] = ["overview", "students", "schedule", "assignments", "recordings", "teachers"];

/** Đọc `?tab=` thành tab hợp lệ. "members" là giá trị cũ (gộp học viên + giảng viên) nên mở tab Học viên; lạ -> Tổng quan. */
export function parseClassPanelTab(value: string | null | undefined): ClassPanelTab {
  if (value === "members") return "students";
  return PANEL_TABS.find((t) => t === value) ?? "overview";
}

/**
 * Quản lý một lớp: tiêu đề + nút chính theo trạng thái, 6 tab (Tổng quan, Học viên, Lịch & buổi học, Bài tập, Bản ghi,
 * Giảng viên). Quyền do backend quyết (can_manage / can_assign_teachers trong chi tiết lớp) nên nút ghi chỉ hiện khi
 * API sẽ cho làm. Dùng chung cho giảng viên (/teacher/classes/:id) và chủ/quản trị tổ chức (/org/classes/:id): phần
 * riêng của giảng viên (điểm danh, đơn vắng, tên khoá, tab Bài tập/Bản ghi) chỉ có khi trang truyền prop tương ứng.
 * Tab chọn qua `tab` + `onTabChange` (trang đồng bộ với `?tab=`); không truyền thì panel tự giữ, mở đầu bằng `initialTab`.
 */
export function ClassManagePanel({
  classId,
  initialTab = "overview",
  tab: controlledTab,
  onTabChange,
  showMessageButton = false,
  attendanceHref,
  absenceRequestsHref,
  courseHrefFor,
  headingLevel,
  assignmentsTab,
  recordingsTab,
  orgArea = false,
}: {
  classId: string;
  initialTab?: ClassPanelTab;
  tab?: ClassPanelTab;
  onTabChange?: (tab: ClassPanelTab) => void;
  /** Nút "Nhắn tin" ở từng học viên: chỉ bật ở trang lớp của giáo viên (chủ tổ chức không có quan hệ nhắn tin này). */
  showMessageButton?: boolean;
  /** Trang điểm danh của lớp. Chỉ trang giảng viên truyền: khu tổ chức không có điểm danh. */
  attendanceHref?: string;
  /** Trang đơn xin vắng; có thì tổng quan đếm đơn chờ duyệt của lớp (API chỉ dành cho giảng viên). */
  absenceRequestsHref?: string;
  /** Link tới khoá của lớp; có thì tiêu đề hiện tên khoá (lấy từ danh sách khoá của giảng viên). */
  courseHrefFor?: (courseId: string) => string;
  /** Cấp thẻ của tên lớp. Khu tổ chức đã có h1 ở khung trang nên truyền "h2". */
  headingLevel?: "h1" | "h2";
  /** Nội dung tab Bài tập / Bản ghi; không truyền thì không có tab đó. */
  assignmentsTab?: ReactNode;
  recordingsTab?: ReactNode;
  /**
   * Đang ở khu tổ chức (/org): bật ô phòng học cho lớp tổ chức (GD1 W1d). Khu giảng viên không truyền nên không hiện ô
   * phòng và không gọi API phòng của tổ chức.
   */
  orgArea?: boolean;
}) {
  const classQuery = useClassById(classId);
  const teachersQuery = useClassTeachersById(classId);
  const studentsQuery = useClassStudentsById(classId);
  const sessionsQuery = useAllClassSessions(classId);
  const assignmentsQuery = useAssignmentsByClass(assignmentsTab ? classId : "");
  const absenceQuery = useTeacherAbsenceRequests(
    { class_id: classId, status: "pending", page_size: 1 },
    { enabled: !!absenceRequestsHref },
  );
  const coursesQuery = useMyCourses(undefined, { enabled: !!courseHrefFor });
  const actions = useClassManageActions(classId);
  const [pending, setPending] = useState<PendingRemoval | null>(null);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [assigning, setAssigning] = useState(false);
  // Vai chọn ở hộp "Gán giảng viên"; null = chưa chọn, dùng vai mặc định theo lớp.
  const [pickedRole, setPickedRole] = useState<TeacherClassRole | null>(null);
  const [editingInfo, setEditingInfo] = useState(false);
  const [localTab, setLocalTab] = useState<ClassPanelTab>(initialTab);
  const tab = controlledTab ?? localTab;
  const changeTab = (next: ClassPanelTab) => {
    setLocalTab(next);
    onTabChange?.(next);
  };

  const cls = classQuery.data;
  const archived = isClassArchived(cls?.status);
  // Lớp lưu trữ chỉ đọc: backend từ chối mọi thao tác ghi (409 CLASS_ARCHIVED), nên các nút ghi ẩn hẳn.
  const canManage = cls?.can_manage === true;
  const canWrite = canManage && !archived;
  // Lớp đã qua ngày kết thúc (backend báo `is_ended`) không ghi danh thêm học viên; các thao tác khác giữ nguyên.
  const canEnroll = canWrite && cls?.is_ended !== true;
  const canAssignTeachers = cls?.can_assign_teachers === true && !archived;
  const teachers = teachersQuery.data ?? [];
  const orgClass = !!cls?.organization_id;
  const hasPrimary = teachers.some((t) => t.role === "primary");
  const assignRole = pickedRole ?? defaultAssignRole(hasPrimary, orgClass);
  const students = studentsQuery.data?.items ?? [];
  const studentTotal = studentsQuery.data?.total ?? students.length;
  const sessions = summarizeSessions(sessionsQuery.data?.sessions ?? []);
  const badge = cls ? getClassDisplayBadge(cls) : null;
  const courseTitle = cls?.course_id ? coursesQuery.data?.find((c) => c.id === cls.course_id)?.title : undefined;
  const dateRange = cls?.start_date && cls.end_date ? `${formatVnDate(cls.start_date)} – ${formatVnDate(cls.end_date)}` : "";

  // Lớp chưa có buổi nào thì trang điểm danh chỉ là trang trống: không đưa nút/link điểm danh (Tổng quan đã có "Tạo lịch học").
  // Đang tải danh sách buổi thì chưa biết lớp có buổi hay không: chưa hiện nút, để không có nút hiện rồi biến mất.
  // Tải lỗi thì vẫn hiện (không chứng minh được lớp trống).
  const attendanceLink = sessionsQuery.isLoading || (sessionsQuery.data && sessions.total === 0) ? undefined : attendanceHref;

  const confirmRemoval = () => {
    if (!pending) return;
    actions.removeTeacher.mutate(pending.id, { onSettled: () => setPending(null) });
  };

  return (
    <QueryState
      hasData={!!cls}
      isLoading={classQuery.isLoading}
      // Backend trả 404 cho lớp không xem được (lớp của tổ chức khác, lớp cá nhân): hiện "Không tìm thấy lớp", không phải lỗi tải.
      isError={classQuery.isError && !(classQuery.error instanceof NotFoundError)}
      error={classQuery.error}
      onRetry={() => classQuery.refetch()}
      isEmpty={!cls}
      emptyTitle="Không tìm thấy lớp"
      emptyDescription="Lớp không tồn tại hoặc bạn không có quyền xem lớp này."
    >
      {cls && badge && (
        <div className="space-y-6">
          <div>
            <TeacherPageHeader
              className="mb-4"
              headingLevel={headingLevel}
              title={
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 break-words">{cls.name}</span>
                  <Badge variant={badge.variant} className="whitespace-nowrap">{badge.label}</Badge>
                  <ClassSourceBadge organizationId={cls.organization_id} />
                </span>
              }
              description={
                (courseTitle || dateRange) && (
                  <>
                    {courseTitle && courseHrefFor && cls.course_id && (
                      <>
                        Khoá:{" "}
                        <Link href={courseHrefFor(cls.course_id)} className="font-medium text-primary-600 hover:underline">
                          {courseTitle}
                        </Link>
                      </>
                    )}
                    {courseTitle && dateRange && " · "}
                    {dateRange}
                  </>
                )
              }
              actions={
                !attendanceLink && !canManage ? undefined : (
                <ClassHeaderActions
                  status={cls.status}
                  archived={archived}
                  canManage={canManage}
                  canWrite={canWrite}
                  canEnroll={canEnroll}
                  attendanceHref={attendanceLink}
                  hasTodaySession={!!sessions.todaySession}
                  activating={actions.update.isPending}
                  reopening={actions.reopen.isPending}
                  onActivate={() => actions.update.mutate({ status: "active" })}
                  onReopen={() => actions.reopen.mutate()}
                  onEnroll={() => setEnrolling(true)}
                  onArchive={() => setConfirmingArchive(true)}
                  archiveBlockedReason={
                    studentTotal > 0 && cls.is_ended !== true ? "Lớp còn học viên: lưu trữ được sau ngày kết thúc." : undefined
                  }
                  onEditInfo={() => setEditingInfo(true)}
                />
                )
              }
            />
            {cls.description && <p className="mb-4 text-sm text-muted-foreground">{cls.description}</p>}
            {cls.status === "draft" && (
              <p className="mb-4 text-sm text-muted-foreground">Lớp đang ở trạng thái nháp: chưa hoạt động cho tới khi được kích hoạt.</p>
            )}
            {archived && (
              <p className="mb-4 text-sm text-muted-foreground">
                Lớp đã lưu trữ: chỉ xem. Điểm số, điểm danh và danh sách vẫn được giữ lại; không thể ghi danh, gán giảng viên
                hay chỉnh sửa cho tới khi mở lại lớp.
              </p>
            )}
            <ClassStatStrip
              studentCount={cls.student_count ?? 0}
              maxStudents={cls.max_students}
              summary={sessionsQuery.data ? sessions : undefined}
              assignmentCount={assignmentsTab && assignmentsQuery.data ? (assignmentsQuery.data.total ?? assignmentsQuery.data.data?.length ?? 0) : undefined}
            />
          </div>

          <Tabs value={tab} onValueChange={(v) => changeTab(v as ClassPanelTab)}>
            <div className="-mx-1 overflow-x-auto px-1 pb-1">
              <TabsList className="w-max justify-start">
                <TabsTrigger value="overview">Tổng quan</TabsTrigger>
                <TabsTrigger value="students">Học viên{studentsQuery.data ? ` (${studentTotal})` : ""}</TabsTrigger>
                <TabsTrigger value="schedule">Lịch &amp; buổi học{sessionsQuery.data ? ` (${sessions.total})` : ""}</TabsTrigger>
                {assignmentsTab && (
                  <TabsTrigger value="assignments">
                    Bài tập{assignmentsQuery.data ? ` (${assignmentsQuery.data.total ?? assignmentsQuery.data.data?.length ?? 0})` : ""}
                  </TabsTrigger>
                )}
                {recordingsTab && <TabsTrigger value="recordings">Bản ghi</TabsTrigger>}
                <TabsTrigger value="teachers">Giảng viên{teachersQuery.data ? ` (${teachers.length})` : ""}</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="overview" className="mt-4">
              <ClassOverviewTab
                query={sessionsQuery}
                summary={sessions}
                canWrite={canWrite}
                attendanceHref={attendanceHref}
                absenceRequestsHref={absenceRequestsHref}
                pendingAbsences={absenceQuery.data?.total ?? 0}
                absencesLoading={absenceQuery.isLoading}
                readOnly={archived}
                onOpenTab={changeTab}
              />
            </TabsContent>
            <TabsContent value="students" className="mt-4">
              <ClassStudentsTab
                query={studentsQuery}
                students={students}
                canEnroll={canEnroll}
                showMessageButton={showMessageButton}
                onEnroll={() => setEnrolling(true)}
              />
            </TabsContent>
            <TabsContent value="schedule" className="mt-4">
              <ClassScheduleSection classId={classId} canWrite={canWrite} organizationId={orgArea ? cls.organization_id : undefined} />
            </TabsContent>
            {assignmentsTab && <TabsContent value="assignments" className="mt-4">{assignmentsTab}</TabsContent>}
            {recordingsTab && <TabsContent value="recordings" className="mt-4">{recordingsTab}</TabsContent>}
            <TabsContent value="teachers" className="mt-4">
              <ClassTeachersTab
                query={teachersQuery}
                teachers={teachers}
                canAssign={canAssignTeachers}
                canChangePrimary={orgClass}
                onAssign={() => setAssigning(true)}
                onMakePrimary={(t) => actions.makePrimaryTeacher.mutate(t.teacher_id)}
                onRemove={(t) => setPending({ kind: "teacher", id: t.teacher_id, name: t.name })}
              />
            </TabsContent>
          </Tabs>

          {!canManage && !archived && <p className="text-sm text-muted-foreground">Bạn chỉ có quyền xem lớp này.</p>}
        </div>
      )}

      {canEnroll && (
        <ClassPersonPickerDialog
          open={enrolling}
          onOpenChange={setEnrolling}
          title="Ghi danh học viên"
          description="Tìm theo tên rồi bấm Ghi danh để thêm học viên vào lớp."
          queryKey={["class-manage", "student-candidates", classId]}
          search={(keyword) => classService.searchEnrollableStudents(classId, keyword)}
          onPick={(id) => actions.enrollStudent.mutate(id)}
          isPicking={actions.enrollStudent.isPending}
          placeholder="Tìm học viên để ghi danh"
          addLabel="Ghi danh"
          // Q4-T16: lớp gắn khoá chỉ ghi danh được học viên đã ghi danh khoá đó (backend SearchEnrollable).
          emptyText={
            cls?.course_id
              ? "Không có học viên phù hợp. Chỉ thêm được học viên đã ghi danh khoá học của lớp này."
              : cls?.organization_id
                ? "Không có học viên phù hợp. Lớp của tổ chức chưa gắn khoá chỉ ghi danh được thành viên của tổ chức: hãy thêm học viên vào tổ chức trước."
                : "Không có học viên phù hợp."
          }
        />
      )}
      {canAssignTeachers && (
        <ClassPersonPickerDialog
          open={assigning}
          onOpenChange={(open) => {
            setAssigning(open);
            if (!open) setPickedRole(null);
          }}
          title="Gán giảng viên"
          description="Chọn vai, tìm theo tên rồi bấm Gán để thêm giảng viên vào lớp."
          header={<ClassAssignTeacherRoleField value={assignRole} onChange={setPickedRole} hasPrimary={hasPrimary} orgClass={orgClass} />}
          queryKey={["class-manage", "teacher-candidates", classId]}
          search={(keyword) => classService.searchAssignableTeachers(classId, keyword)}
          onPick={(id) => actions.assignTeacher.mutate({ teacherId: id, role: assignRole })}
          isPicking={actions.assignTeacher.isPending}
          placeholder="Tìm giảng viên theo tên"
          addLabel="Gán"
          emptyText="Không có giảng viên phù hợp."
          excludeIds={teachers.map((t) => t.teacher_id)}
        />
      )}

      {canWrite && (
        <ClassInfoEditDialog
          cls={{ ...cls, student_count: studentsQuery.data ? studentTotal : cls.student_count }}
          open={editingInfo}
          allowRoom={orgArea}
          onOpenChange={setEditingInfo}
        />
      )}

      <ClassManageConfirmDialogs
        archiving={confirmingArchive}
        onArchivingChange={setConfirmingArchive}
        archivePending={actions.update.isPending}
        onArchive={() => actions.update.mutate({ status: "archived" }, { onSettled: () => setConfirmingArchive(false) })}
        removal={pending}
        onRemovalCancel={() => setPending(null)}
        removalPending={actions.removeTeacher.isPending}
        onRemoveConfirm={confirmRemoval}
      />
    </QueryState>
  );
}
