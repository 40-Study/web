"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { OrgCan } from "@/components/org/org-can";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useActiveOrgId, useCreateOrgClass, useOrgMembers } from "@/hooks/queries/use-org-area";
import { useOrgPermissions } from "@/hooks/queries/use-org-permissions";
import { useMyPlatformFee, usePlatformFeeScope } from "@/hooks/queries/use-platform-fee";
import { parseClassCapacity } from "@/lib/class-capacity";
import {
  ORG_CLASS_FEE_LOCKED_MESSAGE,
  ORG_CLASS_NAME_MAX,
  describeOrgClassCreateError,
  isOrgFeeExpiredError,
  validateOrgClassName,
} from "../_lib/org-class-create";

/**
 * Tổ chức đang quá hạn phí sàn (GD0 B0e: vai làm việc của tổ chức chỉ còn đọc). Chỉ biết được khi vai này đọc được phí sàn
 * (ORG_PLATFORM_FEE_MANAGE / ORG_FINANCE_VIEW); vai khác thì backend vẫn trả 403 PLATFORM_FEE_EXPIRED và hộp báo lỗi đó.
 */
function useOrgFeeLocked(): boolean {
  const { ownerType } = usePlatformFeeScope();
  const fee = useMyPlatformFee();
  return ownerType === "ORG" && fee.data?.subscription?.locked === true;
}

/**
 * Nút "Tạo lớp" của /org/classes: chỉ hiện khi có ORG_CLASSES_MANAGE ở tổ chức đang chọn. Backend còn cho vai ORG_TEACHER
 * tạo lớp trong tổ chức (giảng viên tự mở lớp ở khu giảng viên), nhưng nút ở khu tổ chức chỉ dành cho người quản lý lớp
 * (quyết định sản phẩm GD1 W1c). Đang tải/lỗi quyền hoặc chưa chọn tổ chức thì không hiện (thất bại đóng).
 */
export function OrgClassCreateAction() {
  return (
    <OrgCan perm="ORG_CLASSES_MANAGE">
      <OrgClassCreateButton />
    </OrgCan>
  );
}

function OrgClassCreateButton() {
  const orgId = useActiveOrgId();
  const feeLockedFromStatus = useOrgFeeLocked();
  // Vai không đọc được phí sàn (vd giáo vụ) chỉ biết tổ chức quá hạn khi lần tạo đầu bị 403 PLATFORM_FEE_EXPIRED.
  const [feeLockedByServer, setFeeLockedByServer] = useState(false);
  const feeLocked = feeLockedFromStatus || feeLockedByServer;
  const [open, setOpen] = useState(false);
  const hintId = useId();

  if (!orgId) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      {/* aria-disabled thay vì disabled: nút vẫn nhận focus bằng bàn phím để trình đọc màn hình đọc được lời giải thích. */}
      <Button
        type="button"
        onClick={() => {
          if (!feeLocked) setOpen(true);
        }}
        aria-disabled={feeLocked || undefined}
        aria-describedby={feeLocked ? hintId : undefined}
      >
        <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
        Tạo lớp
      </Button>
      {feeLocked && (
        <p id={hintId} className="max-w-xs text-right text-xs text-muted-foreground">
          {ORG_CLASS_FEE_LOCKED_MESSAGE}
        </p>
      )}
      {open && (
        <OrgClassCreateDialog orgId={orgId} onClose={() => setOpen(false)} onFeeLocked={() => setFeeLockedByServer(true)} />
      )}
    </div>
  );
}

function OrgClassCreateDialog({
  orgId,
  onClose,
  onFeeLocked,
}: {
  orgId: string;
  onClose: () => void;
  onFeeLocked: () => void;
}) {
  const router = useRouter();
  const create = useCreateOrgClass(orgId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [maxStudents, setMaxStudents] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [teacherError, setTeacherError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const capacity = parseClassCapacity(maxStudents);
  const capacityError =
    capacity.kind === "invalid" ? "Nhập số nguyên lớn hơn 0 hoặc để trống nếu không giới hạn." : undefined;

  const close = () => {
    if (!create.isPending) onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (create.isPending) return;
    const invalidName = validateOrgClassName(name);
    setNameError(invalidName);
    if (invalidName || capacity.kind === "invalid") return;
    setFormError(null);
    setTeacherError(null);
    try {
      const created = await create.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        max_students: capacity.kind === "valid" ? capacity.value : undefined,
        primary_teacher_id: teacherId || undefined,
      });
      toast.success("Đã tạo lớp học");
      onClose();
      router.push(`/org/classes/${created.id}`);
    } catch (error) {
      if (isOrgFeeExpiredError(error)) onFeeLocked();
      const view = describeOrgClassCreateError(error);
      if (view.field === "teacher") setTeacherError(view.message);
      else setFormError(view.message);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Tạo lớp</DialogTitle>
        <DialogDescription>
          Lớp mới thuộc tổ chức và bắt đầu ở trạng thái Nháp. Sau khi tạo, ghi danh học viên và kích hoạt lớp ở trang lớp.
        </DialogDescription>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input
            label="Tên lớp"
            value={name}
            maxLength={ORG_CLASS_NAME_MAX}
            required
            placeholder="VD: Lớp A - K67"
            error={nameError ?? undefined}
            onChange={(e) => {
              setName(e.target.value);
              if (nameError) setNameError(null);
            }}
          />
          <Textarea
            label="Mô tả"
            rows={2}
            value={description}
            placeholder="Mô tả ngắn về lớp học"
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Số học viên tối đa"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={maxStudents}
            placeholder="Để trống nếu không giới hạn"
            error={capacityError}
            onChange={(e) => setMaxStudents(e.target.value)}
          />
          <PrimaryTeacherField
            orgId={orgId}
            value={teacherId}
            error={teacherError}
            onChange={(id) => {
              setTeacherId(id);
              if (teacherError) setTeacherError(null);
            }}
          />
          {formError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={close}>
              Huỷ
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}
              Tạo lớp
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Radix SelectItem không nhận value rỗng: "chưa chọn" dùng giá trị này, đổi về "" ở ranh giới. */
const NO_TEACHER = "__none__";
const NO_TEACHER_HINT =
  "Để trống: nếu bạn là giảng viên, bạn sẽ là giảng viên chính; nếu không, lớp chưa có giảng viên và gán sau ở trang lớp.";

/**
 * Ô chọn giảng viên chính (tuỳ chọn, GD1 B1c). Danh sách lấy từ thành viên tổ chức có vai Giảng viên (ORG_TEACHER);
 * API thành viên cần ORG_MEMBERS_MANAGE nên người thiếu quyền đó chỉ thấy lời hướng dẫn gán sau. Backend còn kiểm người
 * được chọn có hồ sơ giảng viên đang hoạt động (400 INVALID_PRIMARY_TEACHER -> câu lỗi dưới ô này).
 */
function PrimaryTeacherField({
  orgId,
  value,
  error,
  onChange,
}: {
  orgId: string;
  value: string;
  error: string | null;
  onChange: (teacherId: string) => void;
}) {
  const fieldId = useId();
  const { hasAny } = useOrgPermissions();
  const canListMembers = hasAny(["ORG_MEMBERS_MANAGE"]);
  const members = useOrgMembers(orgId, { enabled: canListMembers });
  const teachers = useMemo(
    () => (members.data ?? []).filter((m) => m.roles.includes("ORG_TEACHER")),
    [members.data]
  );

  if (!canListMembers) return <p className="text-sm text-muted-foreground">{NO_TEACHER_HINT}</p>;

  const hint = members.isError
    ? "Chưa tải được danh sách giảng viên. Có thể tạo lớp rồi gán giảng viên ở trang lớp."
    : members.data && teachers.length === 0
      ? "Tổ chức chưa có thành viên vai Giảng viên. Tạo lớp rồi gán giảng viên sau."
      : NO_TEACHER_HINT;
  const describedBy = [`${fieldId}-hint`, error ? `${fieldId}-error` : null].filter(Boolean).join(" ");

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${fieldId}-teacher`}>Giảng viên chính</Label>
      <Select
        value={value || NO_TEACHER}
        onValueChange={(v) => onChange(v === NO_TEACHER ? "" : v)}
        disabled={members.isLoading || teachers.length === 0}
      >
        <SelectTrigger id={`${fieldId}-teacher`} aria-invalid={error ? true : undefined} aria-describedby={describedBy}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TEACHER}>Chưa chọn — gán sau</SelectItem>
          {teachers.map((t) => (
            <SelectItem key={t.user_id} value={t.user_id}>
              {t.email ? `${t.name} (${t.email})` : t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p id={`${fieldId}-error`} role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <p id={`${fieldId}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
