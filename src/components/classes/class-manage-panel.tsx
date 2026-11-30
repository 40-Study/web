"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Loader2, PlayCircle, UserMinus } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { NotFoundError } from "@/lib/errors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ClassScheduleSection } from "@/components/classes/class-schedule-section";
import { MessageUserButton } from "@/components/chat/message-user-button";
import { ClassSourceBadge } from "@/components/classes/class-source-badge";
import { PersonPicker } from "@/components/classes/person-picker";
import {
  useClassById,
  useClassManageActions,
  useClassStudentsById,
  useClassTeachersById,
} from "@/hooks/queries/use-class-manage";
import { getClassDisplayBadge, isClassArchived } from "@/lib/class-status";
import { classService } from "@/services/class.service";

type PendingRemoval = { kind: "teacher" | "student"; id: string; name: string };
export type ClassPanelTab = "members" | "schedule";

/**
 * Quản lý một lớp: kích hoạt (draft → active), gán/gỡ giảng viên, ghi danh/gỡ học viên.
 *
 * Quyền do backend quyết (can_manage / can_assign_teachers trong chi tiết lớp, tính bằng chính hàm kiểm của
 * các thao tác ghi), nên nút chỉ hiện khi API sẽ cho làm. Dùng chung cho giảng viên (/teacher/classes/:id)
 * và chủ/quản trị tổ chức (/org/classes/:id). Tab "Lịch học": lịch lặp hằng tuần, sinh buổi học, buổi học lẻ;
 * `initialTab` cho phép dẫn thẳng vào tab đó (vd. từ trang điểm danh khi lớp chưa có buổi học).
 */
export function ClassManagePanel({
  classId,
  initialTab = "members",
  showMessageButton = false,
}: {
  classId: string;
  initialTab?: ClassPanelTab;
  /** Nút "Nhắn tin" ở từng học viên: chỉ bật ở trang lớp của giáo viên (chủ tổ chức không có quan hệ nhắn tin này). */
  showMessageButton?: boolean;
}) {
  const classQuery = useClassById(classId);
  const teachersQuery = useClassTeachersById(classId);
  const studentsQuery = useClassStudentsById(classId);
  const actions = useClassManageActions(classId);
  const [pending, setPending] = useState<PendingRemoval | null>(null);
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const [tab, setTab] = useState<ClassPanelTab>(initialTab);

  const cls = classQuery.data;
  const archived = isClassArchived(cls?.status);
  // Lớp lưu trữ chỉ đọc: backend từ chối mọi thao tác ghi (409 CLASS_ARCHIVED), nên các nút ghi ẩn hẳn.
  const canManage = cls?.can_manage === true;
  const canWrite = canManage && !archived;
  const canAssignTeachers = cls?.can_assign_teachers === true && !archived;
  const teachers = teachersQuery.data ?? [];
  const students = studentsQuery.data?.items ?? [];

  const confirmRemoval = () => {
    if (!pending) return;
    const mutation = pending.kind === "teacher" ? actions.removeTeacher : actions.removeStudent;
    mutation.mutate(pending.id, { onSettled: () => setPending(null) });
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
      {cls && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="truncate text-xl">{cls.name}</CardTitle>
                {cls.description && <p className="mt-1 text-sm text-muted-foreground">{cls.description}</p>}
                <p className="mt-2 text-sm text-muted-foreground">
                  {cls.student_count ?? 0}
                  {cls.max_students ? ` / ${cls.max_students}` : ""} học viên · {cls.teacher_count ?? 0} giảng viên
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={getClassDisplayBadge(cls).variant} className="whitespace-nowrap">{getClassDisplayBadge(cls).label}</Badge>
                <ClassSourceBadge organizationId={cls.organization_id} />
                {canManage && cls.status === "draft" && (
                  <Button onClick={() => actions.update.mutate({ status: "active" })} disabled={actions.update.isPending}>
                    {actions.update.isPending ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <PlayCircle className="mr-1 h-4 w-4" aria-hidden="true" />
                    )}
                    Kích hoạt lớp
                  </Button>
                )}
                {canManage && archived && (
                  <Button onClick={() => actions.reopen.mutate()} disabled={actions.reopen.isPending}>
                    {actions.reopen.isPending ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArchiveRestore className="mr-1 h-4 w-4" aria-hidden="true" />
                    )}
                    Mở lại lớp
                  </Button>
                )}
                {/* Chủ/quản trị tổ chức chỉ được lưu trữ lớp, không xoá (xoá vĩnh viễn là việc của quản trị viên hệ thống). */}
                {canWrite && (
                  <Button variant="outline" onClick={() => setConfirmingArchive(true)} disabled={actions.update.isPending}>
                    <Archive className="mr-1 h-4 w-4" aria-hidden="true" />
                    Lưu trữ lớp
                  </Button>
                )}
              </div>
            </CardHeader>
            {cls.status === "draft" && (
              <CardContent className="pt-0 text-sm text-muted-foreground">
                Lớp đang ở trạng thái nháp: chưa hoạt động cho tới khi được kích hoạt.
              </CardContent>
            )}
            {archived && (
              <CardContent className="pt-0 text-sm text-muted-foreground">
                Lớp đã lưu trữ: chỉ xem. Điểm số, điểm danh và danh sách vẫn được giữ lại; không thể ghi danh, gán giảng viên
                hay chỉnh sửa cho tới khi mở lại lớp.
              </CardContent>
            )}
          </Card>

          <Tabs value={tab} onValueChange={(v) => setTab(v as ClassPanelTab)}>
            <TabsList>
              <TabsTrigger value="members">Thành viên</TabsTrigger>
              <TabsTrigger value="schedule">Lịch học</TabsTrigger>
            </TabsList>
            <TabsContent value="members" className="mt-4">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Giảng viên ({teachers.length})</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <QueryState
                    hasData={teachersQuery.data !== undefined}
                    isLoading={teachersQuery.isLoading}
                    isError={teachersQuery.isError}
                    error={teachersQuery.error}
                    onRetry={() => teachersQuery.refetch()}
                    isEmpty={teachers.length === 0}
                    emptyTitle="Chưa có giảng viên"
                    emptyDescription="Lớp này chưa được gán giảng viên nào."
                  >
                    <ul className="divide-y divide-border">
                      {teachers.map((t) => (
                        <li key={t.teacher_id} className="flex items-center justify-between gap-2 py-2">
                          <span className="truncate text-sm font-medium">{t.name}</span>
                          <span className="flex items-center gap-2">
                            <Badge variant="outline">{t.role === "assistant" ? "Trợ giảng" : "Giảng viên chính"}</Badge>
                            {canAssignTeachers && (
                              <Button
                                variant="destructiveGhost"
                                size="sm"
                                aria-label={`Gỡ giảng viên ${t.name}`}
                                onClick={() => setPending({ kind: "teacher", id: t.teacher_id, name: t.name })}
                              >
                                <UserMinus className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </QueryState>
                  {canAssignTeachers && (
                    <PersonPicker
                      queryKey={["class-manage", "teacher-candidates", classId]}
                      search={(keyword) => classService.searchAssignableTeachers(classId, keyword)}
                      onPick={(id) => actions.assignTeacher.mutate(id)}
                      isPicking={actions.assignTeacher.isPending}
                      placeholder="Tìm giảng viên theo tên"
                      addLabel="Gán"
                      emptyText="Không có giảng viên phù hợp."
                      excludeIds={teachers.map((t) => t.teacher_id)}
                    />
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Học viên ({studentsQuery.data?.total ?? students.length})</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <QueryState
                    hasData={studentsQuery.data !== undefined}
                    isLoading={studentsQuery.isLoading}
                    isError={studentsQuery.isError}
                    error={studentsQuery.error}
                    onRetry={() => studentsQuery.refetch()}
                    isEmpty={students.length === 0}
                    emptyTitle="Chưa có học viên"
                    emptyDescription="Lớp này chưa có học viên nào."
                  >
                    <ul className="divide-y divide-border">
                      {students.map((s) => (
                        <li key={s.student_id} className="flex items-center justify-between gap-2 py-2">
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                          {showMessageButton && <MessageUserButton userId={s.student_id} name={s.name} />}
                          {canWrite && (
                            <Button
                              variant="destructiveGhost"
                              size="sm"
                              aria-label={`Gỡ học viên ${s.name}`}
                              onClick={() => setPending({ kind: "student", id: s.student_id, name: s.name })}
                            >
                              <UserMinus className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </QueryState>
                  {canWrite && (
                    <PersonPicker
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
                          : "Không có học viên phù hợp."
                      }
                    />
                  )}
                </CardContent>
              </Card>
            </div>
            </TabsContent>
            <TabsContent value="schedule" className="mt-4">
              <ClassScheduleSection classId={classId} canWrite={canWrite} />
            </TabsContent>
          </Tabs>

          {!canManage && !archived && (
            <p className="text-sm text-muted-foreground">Bạn chỉ có quyền xem lớp này.</p>
          )}
        </div>
      )}

      <Dialog open={confirmingArchive} onOpenChange={setConfirmingArchive}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lưu trữ lớp này?</DialogTitle>
            <DialogDescription>
              Lớp sẽ chuyển sang trạng thái đã lưu trữ và không còn hoạt động. Dữ liệu điểm số, điểm danh và học viên vẫn được giữ lại.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmingArchive(false)}>
              Huỷ
            </Button>
            <Button
              disabled={actions.update.isPending}
              onClick={() => actions.update.mutate({ status: "archived" }, { onSettled: () => setConfirmingArchive(false) })}
            >
              Lưu trữ lớp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending?.kind === "teacher" ? "Gỡ giảng viên khỏi lớp?" : "Gỡ học viên khỏi lớp?"}</DialogTitle>
            <DialogDescription>
              {pending?.name} sẽ không còn trong lớp này.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              Huỷ
            </Button>
            <Button variant="destructive" onClick={confirmRemoval} disabled={actions.removeTeacher.isPending || actions.removeStudent.isPending}>
              Gỡ khỏi lớp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </QueryState>
  );
}
