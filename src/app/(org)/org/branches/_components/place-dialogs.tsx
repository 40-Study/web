"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import { OptionSelect } from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCreateOrgBranch,
  useCreateOrgRoom,
  useUpdateOrgBranch,
  useUpdateOrgRoom,
} from "@/hooks/queries/use-org-branches";
import { ORG_PLACE_STATUS_LABEL, describePlaceError, isFeeExpiredError, isPlaceGoneError } from "@/lib/org-rooms";
import type { OrgBranch, OrgPlaceStatus, OrgRoom } from "@/services/org-branch.service";
import {
  BRANCH_ADDRESS_MAX,
  PLACE_NAME_MAX,
  ROOM_CAPACITY_ERROR,
  branchInitialValues,
  buildBranchUpdate,
  buildRoomUpdate,
  parseRoomCapacity,
  roomInitialValues,
  validateBranchAddress,
  validatePlaceName,
} from "../_lib/place-form";

const STATUS_OPTIONS = (Object.keys(ORG_PLACE_STATUS_LABEL) as OrgPlaceStatus[]).map((value) => ({
  value,
  label: ORG_PLACE_STATUS_LABEL[value],
}));

interface DialogCallbacks {
  onClose: () => void;
  /** Lần ghi bị 403 PLATFORM_FEE_EXPIRED: trang chuyển sang chỉ đọc. */
  onFeeLocked: () => void;
}

function StatusField({ value, onChange, hint }: { value: OrgPlaceStatus; onChange: (v: OrgPlaceStatus) => void; hint: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Trạng thái</Label>
      <OptionSelect
        id={id}
        aria-describedby={`${id}-hint`}
        value={value}
        onValueChange={(v) => onChange(v as OrgPlaceStatus)}
        options={STATUS_OPTIONS}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

/** Hộp thêm / sửa chi nhánh. `branch` null = thêm mới. Chỉ mount khi đang mở. */
export function BranchDialog({ orgId, branch, onClose, onFeeLocked }: DialogCallbacks & { orgId: string; branch: OrgBranch | null }) {
  const create = useCreateOrgBranch(orgId);
  const update = useUpdateOrgBranch(orgId);
  const pending = create.isPending || update.isPending;
  const [values, setValues] = useState(() => branchInitialValues(branch));
  const [nameError, setNameError] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const close = () => {
    if (!pending) onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const invalidName = validatePlaceName(values.name, "branch");
    const invalidAddress = validateBranchAddress(values.address);
    setNameError(invalidName);
    setAddressError(invalidAddress);
    if (invalidName || invalidAddress) return;
    setFormError(null);
    try {
      if (branch) {
        const input = buildBranchUpdate(branch, values);
        if (Object.keys(input).length > 0) await update.mutateAsync({ id: branch.id, input });
        toast.success("Đã lưu chi nhánh");
      } else {
        await create.mutateAsync({ name: values.name.trim(), address: values.address.trim() || undefined, status: values.status });
        toast.success("Đã thêm chi nhánh");
      }
      onClose();
    } catch (error) {
      const view = describePlaceError(error, "Chưa lưu được chi nhánh. Hãy thử lại.");
      if (isFeeExpiredError(error)) onFeeLocked();
      if (isPlaceGoneError(error)) {
        toast.error(view.message);
        onClose();
        return;
      }
      if (view.field === "name") setNameError(view.message);
      else setFormError(view.message);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{branch ? "Sửa chi nhánh" : "Thêm chi nhánh"}</DialogTitle>
          <DialogDescription>Tên chi nhánh không được trùng với chi nhánh khác của tổ chức.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Input
            label="Tên chi nhánh"
            required
            maxLength={PLACE_NAME_MAX}
            value={values.name}
            placeholder="VD: Cơ sở Cầu Giấy"
            error={nameError ?? undefined}
            onChange={(e) => {
              setValues((v) => ({ ...v, name: e.target.value }));
              if (nameError) setNameError(null);
            }}
          />
          <Input
            label="Địa chỉ"
            maxLength={BRANCH_ADDRESS_MAX}
            value={values.address}
            placeholder="Không bắt buộc"
            error={addressError ?? undefined}
            onChange={(e) => {
              setValues((v) => ({ ...v, address: e.target.value }));
              if (addressError) setAddressError(null);
            }}
          />
          <StatusField
            value={values.status}
            onChange={(status) => setValues((v) => ({ ...v, status }))}
            hint="Chi nhánh ngưng hoạt động vẫn hiện trong danh sách nhưng phòng của nó không gắn mới vào lớp hay buổi học được."
          />
          {formError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={close}>
              Huỷ
            </Button>
            <Button type="submit" isLoading={pending} disabled={pending}>
              {branch ? "Lưu" : "Thêm chi nhánh"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Hộp thêm / sửa phòng học. `room` null = thêm mới vào `defaultBranchId`. Chỉ mount khi đang mở. */
export function RoomDialog({
  orgId,
  room,
  branches,
  defaultBranchId,
  onClose,
  onFeeLocked,
}: DialogCallbacks & { orgId: string; room: OrgRoom | null; branches: OrgBranch[]; defaultBranchId?: string }) {
  const create = useCreateOrgRoom(orgId);
  const update = useUpdateOrgRoom(orgId);
  const pending = create.isPending || update.isPending;
  const branchFieldId = useId();
  const [values, setValues] = useState(() => roomInitialValues(room, defaultBranchId));
  const [nameError, setNameError] = useState<string | null>(null);
  const [branchError, setBranchError] = useState<string | null>(null);
  const [capacityError, setCapacityError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const close = () => {
    if (!pending) onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const invalidName = validatePlaceName(values.name, "room");
    const capacity = parseRoomCapacity(values.capacity);
    const invalidBranch = values.branchId ? null : "Hãy chọn chi nhánh.";
    setNameError(invalidName);
    setBranchError(invalidBranch);
    setCapacityError(capacity.kind === "invalid" ? ROOM_CAPACITY_ERROR : null);
    if (invalidName || invalidBranch || capacity.kind === "invalid") return;
    setFormError(null);
    try {
      if (room) {
        const input = buildRoomUpdate(room, values);
        if (Object.keys(input).length > 0) await update.mutateAsync({ id: room.id, input });
        toast.success("Đã lưu phòng học");
      } else {
        await create.mutateAsync({
          branch_id: values.branchId,
          name: values.name.trim(),
          capacity: capacity.kind === "valid" ? capacity.value : undefined,
          status: values.status,
        });
        toast.success("Đã thêm phòng học");
      }
      onClose();
    } catch (error) {
      const view = describePlaceError(error, "Chưa lưu được phòng học. Hãy thử lại.");
      if (isFeeExpiredError(error)) onFeeLocked();
      if (isPlaceGoneError(error)) {
        toast.error(view.message);
        onClose();
        return;
      }
      if (view.field === "name") setNameError(view.message);
      else if (view.field === "branch") setBranchError(view.message);
      else setFormError(view.message);
    }
  };

  const branchOptions = branches.map((b) => ({
    value: b.id,
    label: b.status === "inactive" ? `${b.name} (ngưng hoạt động)` : b.name,
  }));
  const branchDescribedBy = branchError ? `${branchFieldId}-error` : undefined;

  return (
    <Dialog open onOpenChange={(next) => !next && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{room ? "Sửa phòng học" : "Thêm phòng học"}</DialogTitle>
          <DialogDescription>Tên phòng không được trùng với phòng khác trong cùng chi nhánh.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={branchFieldId}>Chi nhánh</Label>
            <OptionSelect
              id={branchFieldId}
              value={values.branchId}
              placeholder="Chọn chi nhánh"
              aria-invalid={branchError ? true : undefined}
              aria-describedby={branchDescribedBy}
              onValueChange={(branchId) => {
                setValues((v) => ({ ...v, branchId }));
                if (branchError) setBranchError(null);
              }}
              options={branchOptions}
            />
            {branchError && (
              <p id={`${branchFieldId}-error`} role="alert" className="text-xs text-red-600 dark:text-red-400">
                {branchError}
              </p>
            )}
          </div>
          <Input
            label="Tên phòng"
            required
            maxLength={PLACE_NAME_MAX}
            value={values.name}
            placeholder="VD: Phòng 101"
            error={nameError ?? undefined}
            onChange={(e) => {
              setValues((v) => ({ ...v, name: e.target.value }));
              if (nameError) setNameError(null);
            }}
          />
          <Input
            label="Sức chứa"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={values.capacity}
            placeholder="Để trống nếu không giới hạn"
            error={capacityError ?? undefined}
            onChange={(e) => {
              setValues((v) => ({ ...v, capacity: e.target.value }));
              if (capacityError) setCapacityError(null);
            }}
          />
          <StatusField
            value={values.status}
            onChange={(status) => setValues((v) => ({ ...v, status }))}
            hint="Phòng ngưng hoạt động vẫn hiện trong danh sách nhưng không gắn mới vào lớp hay buổi học được."
          />
          {formError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={close}>
              Huỷ
            </Button>
            <Button type="submit" isLoading={pending} disabled={pending}>
              {room ? "Lưu" : "Thêm phòng"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
