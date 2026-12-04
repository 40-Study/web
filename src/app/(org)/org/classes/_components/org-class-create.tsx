"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { OrgCan } from "@/components/org/org-can";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useActiveOrgId, useCreateOrgClass } from "@/hooks/queries/use-org-area";
import { useMyPlatformFee, usePlatformFeeScope } from "@/hooks/queries/use-platform-fee";
import { parseClassCapacity } from "@/lib/class-capacity";
import {
  ORG_CLASS_FEE_LOCKED_MESSAGE,
  ORG_CLASS_NAME_MAX,
  describeOrgClassCreateError,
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

/** Nút "Tạo lớp" của /org/classes: chỉ hiện khi có ORG_CLASSES_MANAGE ở tổ chức đang chọn. */
export function OrgClassCreateAction() {
  return (
    <OrgCan perm="ORG_CLASSES_MANAGE">
      <OrgClassCreateButton />
    </OrgCan>
  );
}

function OrgClassCreateButton() {
  const orgId = useActiveOrgId();
  const feeLocked = useOrgFeeLocked();
  const [open, setOpen] = useState(false);
  const hintId = useId();

  if (!orgId) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        onClick={() => setOpen(true)}
        disabled={feeLocked}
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
      {open && <OrgClassCreateDialog orgId={orgId} onClose={() => setOpen(false)} />}
    </div>
  );
}

function OrgClassCreateDialog({ orgId, onClose }: { orgId: string; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateOrgClass(orgId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [maxStudents, setMaxStudents] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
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
    try {
      const created = await create.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        max_students: capacity.kind === "valid" ? capacity.value : undefined,
      });
      toast.success("Đã tạo lớp học");
      onClose();
      router.push(`/org/classes/${created.id}`);
    } catch (error) {
      setFormError(describeOrgClassCreateError(error));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogTitle>Tạo lớp</DialogTitle>
        <DialogDescription>
          Lớp mới thuộc tổ chức, bắt đầu ở trạng thái Nháp và bạn là giảng viên chính. Gán thêm giảng viên, ghi danh học viên
          và kích hoạt lớp ở trang lớp sau khi tạo.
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
