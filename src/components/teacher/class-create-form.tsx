"use client";

import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ClassSourceBadge } from "@/components/classes/class-source-badge";
import { ClassOrganizationField } from "@/components/teacher/class-organization-field";
import { classService, type Class } from "@/services/class.service";

/**
 * Form tạo lớp trong một khoá. Người dùng thuộc tổ chức thì có ô chọn tổ chức; chọn tổ chức thì gửi
 * `organization_id`, không chọn thì lớp là lớp cá nhân (bỏ trống field, backend để NULL).
 */
export function ClassCreateForm({
  courseId,
  onCreated,
  onCancel,
}: {
  courseId: string;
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

  const capacityText = maxStudents.trim();
  const validCapacity = capacityText === "" || (
    /^\d+$/.test(capacityText) && Number.isSafeInteger(Number(capacityText)) && Number(capacityText) > 0
  );
  const capacityError = validCapacity ? null : "Nhập số nguyên lớn hơn 0 hoặc để trống nếu không giới hạn.";

  const handleCreate = async () => {
    if (!name.trim() || creating || !validCapacity) return;
    setCreating(true);
    try {
      const created = await classService.create(courseId, {
        name: name.trim(),
        description: desc.trim() || undefined,
        max_students: capacityText ? Number(capacityText) : undefined,
        organization_id: organizationId || undefined,
      });
      toast.success("Đã tạo lớp học");
      setName("");
      setDesc("");
      setMaxStudents("");
      setOrganizationId("");
      onCreated(created);
    } catch {
      toast.error("Không thể tạo lớp học");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${fieldId}-name`}>Tên lớp *</Label>
        <Input id={`${fieldId}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Lớp A - K67" />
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
      {/* Q4-T20: ClassSourceBadge là <div>; <div> trong <p> làm React báo lỗi hydration. */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        Lớp sẽ được tạo là <ClassSourceBadge organizationId={organizationId || null} />
      </div>
      <div className="flex gap-2 pt-2">
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>Huỷ</Button>
        )}
        <Button onClick={handleCreate} disabled={!name.trim() || creating || !validCapacity} className="flex-1">
          {creating && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
          Tạo lớp
        </Button>
      </div>
    </div>
  );
}
