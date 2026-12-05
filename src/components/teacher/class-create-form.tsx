"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ClassSourceBadge } from "@/components/classes/class-source-badge";
import { ClassOrganizationField } from "@/components/teacher/class-organization-field";
import { ClassSchedulePlanEditor } from "@/components/teacher/class-schedule-plan-editor";
import { useClassSchedulePlanSubmit } from "@/hooks/use-class-schedule-plan-submit";
import { classService, type Class } from "@/services/class.service";
import { CLASS_NEEDS_COHORT_MESSAGE, isCohortCourse, isNotCohortError } from "@/lib/course-delivery-mode";
import { getErrorMessage } from "@/lib/error-messages";
import { parseClassCapacity } from "@/lib/class-capacity";

/**
 * Form tạo lớp trong một khoá. Người dùng thuộc tổ chức thì có ô chọn tổ chức; chọn tổ chức thì gửi
 * `organization_id`, không chọn thì lớp là lớp cá nhân (bỏ trống field, backend để NULL).
 * Có bản lịch đã xem đề xuất (ClassSchedulePlanEditor) thì tạo lớp rồi xác nhận lịch ngay (lưu lịch tuần + sinh buổi gắn bài). Lịch còn
 * dòng lỗi thì không tạo lớp (sửa hoặc "Bỏ lịch"). Xác nhận lỗi sau khi lớp đã tạo: giữ nguyên bản lịch, giảng viên sửa rồi "Lưu lịch
 * cho lớp" (xác nhận lại cho đúng lớp vừa tạo), hoặc bỏ qua để xếp lịch sau ở tab Lịch.
 */
const CLASS_NAME_MIN = 2;
const CLASS_NAME_MAX = 255;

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
  const fieldId = useId();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [maxStudents, setMaxStudents] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [creating, setCreating] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const { plan, serverError, saving, onStateChange, confirm } = useClassSchedulePlanSubmit();
  // Lớp đã tạo nhưng lịch chưa lưu được: lần bấm tiếp theo chỉ xác nhận lại lịch cho lớp này.
  const [pendingClass, setPendingClass] = useState<Class | null>(null);
  const busy = creating || saving;

  // Cùng luật với hộp "Sửa thông tin lớp" (`lib/class-capacity.ts`); trống = không giới hạn.
  const capacity = parseClassCapacity(maxStudents);
  const validCapacity = capacity.kind !== "invalid";
  const capacityError = validCapacity ? null : "Nhập số nguyên lớn hơn 0 hoặc để trống nếu không giới hạn.";
  // Backend (GD1 B1c) đòi tên 2–255 ký tự sau khi bỏ khoảng trắng hai đầu; ô nhập đã chặn quá 255.
  const trimmedName = name.trim();
  const validName = trimmedName.length >= CLASS_NAME_MIN;
  const nameError = trimmedName.length > 0 && !validName ? `Tên lớp cần ít nhất ${CLASS_NAME_MIN} ký tự.` : null;

  const finish = (created: Class) => {
    setPendingClass(null);
    setEditorKey((k) => k + 1);
    setName("");
    setDesc("");
    setMaxStudents("");
    setOrganizationId("");
    onCreated(created);
  };

  const savePlanFor = async (created: Class) => {
    if (await confirm(created.id, "Đã tạo lớp nhưng chưa lưu được lịch")) finish(created);
    else setPendingClass(created);
  };

  const handleCreate = async () => {
    if (busy || plan.status === "invalid") return;
    if (pendingClass) {
      await savePlanFor(pendingClass);
      return;
    }
    if (!validName || !validCapacity) return;
    setCreating(true);
    let created: Class;
    try {
      created = await classService.create(courseId, {
        name: name.trim(),
        description: desc.trim() || undefined,
        max_students: capacity.kind === "valid" ? capacity.value : undefined,
        organization_id: organizationId || undefined,
      });
    } catch (error) {
      toast.error(isNotCohortError(error) ? CLASS_NEEDS_COHORT_MESSAGE : getErrorMessage(error, "Không thể tạo lớp học"));
      setCreating(false);
      return;
    }
    setCreating(false);
    if (plan.status === "ready") await savePlanFor(created);
    else {
      toast.success("Đã tạo lớp học");
      finish(created);
    }
  };

  const planBlocked = plan.status === "invalid";
  const submitLabel = pendingClass ? "Lưu lịch cho lớp" : plan.status === "none" ? "Tạo lớp" : "Tạo lớp và xác nhận lịch";
  const submitDisabled = busy || planBlocked || (pendingClass ? plan.status !== "ready" : !validName || !validCapacity);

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
      {/* Lớp đã tạo: thông tin lớp khoá lại, chỉ còn sửa lịch. */}
      <fieldset disabled={pendingClass !== null} className="min-w-0 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${fieldId}-name`}>Tên lớp *</Label>
          <Input id={`${fieldId}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Lớp A - K67"
            maxLength={CLASS_NAME_MAX} aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${fieldId}-name-error` : undefined} />
          {nameError && <p id={`${fieldId}-name-error`} role="alert" className="text-sm text-red-600">{nameError}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${fieldId}-description`}>Mô tả</Label>
          <Textarea id={`${fieldId}-description`} rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Mô tả về lớp học..." />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${fieldId}-capacity`}>Số học viên tối đa</Label>
          <Input id={`${fieldId}-capacity`} type="text" inputMode="numeric" autoComplete="off"
            value={maxStudents} onChange={(e) => setMaxStudents(e.target.value)} placeholder="30" className="w-32"
            aria-invalid={!validCapacity} aria-describedby={capacityError ? `${fieldId}-capacity-error` : undefined} />
          {capacityError && <p id={`${fieldId}-capacity-error`} role="alert" className="text-sm text-red-600">{capacityError}</p>}
        </div>
        <ClassOrganizationField value={organizationId} onChange={setOrganizationId} />
      </fieldset>
      <ClassSchedulePlanEditor key={editorKey} target={{ courseId }} onStateChange={onStateChange} serverError={serverError} disabled={busy} />
      {pendingClass && (
        <div role="status" className="space-y-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <p>
            Đã tạo lớp <strong>{pendingClass.name}</strong> nhưng lịch chưa lưu được. Sửa lịch ở trên rồi bấm <strong>Lưu lịch cho lớp</strong>,
            hoặc bỏ qua để xếp lịch sau ở tab Lịch của lớp.
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => finish(pendingClass)} disabled={busy}>
            Bỏ qua, xếp lịch sau
          </Button>
        </div>
      )}
      {planBlocked && !pendingClass && (
        <p className="text-sm text-destructive">
          Lịch còn buổi cần sửa. Sửa các buổi được đánh dấu, hoặc bấm <strong>Bỏ lịch</strong> để chỉ tạo lớp.
        </p>
      )}
      {/* Q4-T20: ClassSourceBadge là <div>; <div> trong <p> làm React báo lỗi hydration. */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        Lớp sẽ được tạo là <ClassSourceBadge organizationId={organizationId || null} />
      </div>
      <div className="flex gap-2 pt-2">
        {onCancel && !pendingClass && (
          <Button variant="outline" onClick={onCancel} disabled={busy}>Huỷ</Button>
        )}
        <Button onClick={handleCreate} disabled={submitDisabled} className="flex-1">
          {busy && <Loader2 className="w-4 h-4 animate-spin mr-1" aria-hidden="true" />}
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
