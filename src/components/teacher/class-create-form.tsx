"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ClassSourceBadge } from "@/components/classes/class-source-badge";
import { ClassOrganizationField } from "@/components/teacher/class-organization-field";
import { classService, type Class } from "@/services/class.service";
import { CLASS_NEEDS_COHORT_MESSAGE, isCohortCourse, isNotCohortError } from "@/lib/course-delivery-mode";
import { getErrorMessage } from "@/lib/error-messages";

/**
 * Form tạo lớp trong một khoá. Người dùng thuộc tổ chức thì có ô chọn tổ chức; chọn tổ chức thì gửi
 * `organization_id`, không chọn thì lớp là lớp cá nhân (bỏ trống field, backend để NULL).
 */
export function ClassCreateForm({
  courseId,
  deliveryMode,
  onCreated,
  onCancel,
}: {
  courseId: string;
  /** Hình thức học của khoá: chỉ khoá học theo lớp (`cohort`) mới tạo được lớp; vắng = tự học. */
  deliveryMode?: string | null;
  onCreated: (created: Class) => void;
  /** Có thì hiện nút "Huỷ" (khi đã có lớp khác để quay về danh sách). */
  onCancel?: () => void;
}) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [maxStudents, setMaxStudents] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      const created = await classService.create(courseId, {
        name: name.trim(),
        description: desc.trim() || undefined,
        max_students: maxStudents ? parseInt(maxStudents) : undefined,
        organization_id: organizationId || undefined,
      });
      toast.success("Đã tạo lớp học");
      setName("");
      setDesc("");
      setMaxStudents("");
      setOrganizationId("");
      onCreated(created);
    } catch (error) {
      toast.error(isNotCohortError(error) ? CLASS_NEEDS_COHORT_MESSAGE : getErrorMessage(error, "Không thể tạo lớp học"));
    } finally {
      setCreating(false);
    }
  };

  if (!isCohortCourse(deliveryMode)) {
    // Khoá tự học không có lớp (backend trả 422 COURSE_NOT_COHORT): không mời điền form, chỉ đường đổi hình thức học.
    return (
      <div className="space-y-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
        <p>
          Khoá học này là khoá <strong>Tự học</strong> nên không có lớp. Muốn mở lớp, đổi Hình thức học sang{" "}
          <strong>Học theo lớp</strong>.
        </p>
        <Link href={`/teacher/courses/${courseId}/edit`} className="font-medium underline">
          Sửa hình thức học
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>Tên lớp *</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Lớp A - K67" />
      </div>
      <div className="space-y-1.5">
        <Label>Mô tả</Label>
        <Textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Mô tả về lớp học..." />
      </div>
      <div className="space-y-1.5">
        <Label>Số học viên tối đa</Label>
        <Input type="number" value={maxStudents} onChange={(e) => setMaxStudents(e.target.value)} placeholder="30" className="w-32" />
      </div>
      <ClassOrganizationField value={organizationId} onChange={setOrganizationId} />
      {/* Q4-T20: ClassSourceBadge là <div>; <div> trong <p> làm React báo lỗi hydration. */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        Lớp sẽ được tạo là <ClassSourceBadge organizationId={organizationId || null} />
      </div>
      <div className="flex gap-2 pt-2">
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>Huỷ</Button>
        )}
        <Button onClick={handleCreate} disabled={!name.trim() || creating} className="flex-1">
          {creating && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
          Tạo lớp
        </Button>
      </div>
    </div>
  );
}
