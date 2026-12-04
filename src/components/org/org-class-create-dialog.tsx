"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClassCreateForm } from "@/components/teacher/class-create-form";
import { orgAreaKeys, useOrgMembers } from "@/hooks/queries/use-org-area";
import { useMyCourses } from "@/hooks/queries/use-courses";
import { getErrorMessage } from "@/lib/error-messages";
import { isCohortCourse } from "@/lib/course-delivery-mode";
import { classService, type Class } from "@/services/class.service";
import { useAuthStore } from "@/stores/auth.store";

const ORG_TEACHER_ROLE = "ORG_TEACHER";
/** Radix SelectItem không nhận value rỗng: "tôi phụ trách" dùng giá trị này. */
const SELF = "__self__";

interface OrgClassCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tổ chức đang chọn: lớp mới luôn thuộc tổ chức này (không cho chọn tổ chức khác). */
  orgId: string;
}

/** Giảng viên chính của lớp mới: người tạo được backend gán sẵn, người khác được gán thêm rồi nâng lên giảng viên chính. */
async function assignOrgClassTeacher(classId: string, teacherId: string) {
  await classService.assignTeacherByClassId(classId, teacherId, "assistant");
  await classService.changeTeacherRoleByClassId(classId, teacherId, "primary");
}

/**
 * "Tạo lớp" ở /org/classes (ORG-1.5): dùng lại form tạo lớp của giảng viên (cùng lịch học đề xuất) với tổ chức cố định là tổ
 * chức đang chọn. Chọn khoá học theo lớp của mình, tuỳ chọn chọn giảng viên phụ trách trong số thành viên có vai ORG_TEACHER
 * (người xem được danh sách thành viên). Backend quyết quyền tạo lớp (ORG_CLASSES_MANAGE hoặc vai giảng viên của tổ chức).
 */
export function OrgClassCreateDialog({ open, onOpenChange, orgId }: OrgClassCreateDialogProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.user?.id);
  const courses = useMyCourses(undefined, { enabled: open });
  const members = useOrgMembers(open ? orgId : "");
  const [courseId, setCourseId] = useState("");
  const [teacherId, setTeacherId] = useState(SELF);

  const cohortCourses = (Array.isArray(courses.data) ? courses.data : []).filter((c) => isCohortCourse(c.delivery_mode));
  const teachers = (members.data ?? []).filter((m) => m.roles.includes(ORG_TEACHER_ROLE) && m.user_id !== myId);

  const handleCreated = async (created: Class) => {
    if (teacherId !== SELF) {
      try {
        await assignOrgClassTeacher(created.id, teacherId);
      } catch (error) {
        toast.error(getErrorMessage(error, "Đã tạo lớp nhưng chưa gán được giảng viên. Hãy gán ở tab Giảng viên của lớp."));
      }
    }
    void qc.invalidateQueries({ queryKey: orgAreaKeys.all });
    setCourseId("");
    setTeacherId(SELF);
    onOpenChange(false);
    router.push(`/org/classes/${created.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Tạo lớp của tổ chức</DialogTitle>
          <DialogDescription>Lớp mới thuộc tổ chức đang chọn, bắt đầu ở trạng thái nháp.</DialogDescription>
        </DialogHeader>
        {courses.isPending ? (
          <Skeleton className="h-11 w-full" aria-busy="true" />
        ) : courses.isError ? (
          <p role="alert" className="text-sm text-destructive">Không tải được danh sách khoá học của bạn. Vui lòng thử lại sau.</p>
        ) : cohortCourses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Bạn chưa có khoá học theo lớp nào. Lớp luôn thuộc một khoá, hãy tạo khoá học (Hình thức học: Học theo lớp) trước.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="org-class-course">Khoá học *</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger id="org-class-course">
                  <SelectValue placeholder="Chọn khoá học theo lớp" />
                </SelectTrigger>
                <SelectContent>
                  {cohortCourses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {teachers.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="org-class-teacher">Giảng viên phụ trách</Label>
                <Select value={teacherId} onValueChange={setTeacherId}>
                  <SelectTrigger id="org-class-teacher">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SELF}>Tôi (người tạo lớp)</SelectItem>
                    {teachers.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Chọn thành viên có vai Giảng viên của tổ chức. Có thể đổi ở tab Giảng viên của lớp.</p>
              </div>
            )}
            {courseId && (
              <ClassCreateForm
                key={courseId}
                courseId={courseId}
                deliveryMode="cohort"
                fixedOrganizationId={orgId}
                onCreated={handleCreated}
                onCancel={() => onOpenChange(false)}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
