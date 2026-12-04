"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateOrgRoom, useUpdateOrgRoom } from "@/hooks/queries/use-org-branches";
import type { OrgRoom } from "@/services/org-facility.service";

interface OrgRoomFormDialogProps {
  orgId: string;
  /** Chi nhánh chứa phòng mới (khi thêm). */
  branchId: string;
  /** Có = sửa phòng này; vắng = thêm mới. */
  room?: OrgRoom;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Thêm / sửa phòng học (tên, sức chứa tuỳ chọn; khi sửa còn bật/tắt hoạt động). Phòng ngừng hoạt động không xếp thêm được. */
export function OrgRoomFormDialog({ orgId, branchId, room, open, onOpenChange }: OrgRoomFormDialogProps) {
  const create = useCreateOrgRoom(orgId);
  const update = useUpdateOrgRoom(orgId);
  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room?.capacity ? String(room.capacity) : "");
  const [active, setActive] = useState(room?.is_active ?? true);
  const pending = create.isPending || update.isPending;
  const trimmed = name.trim();
  const capacityValue = capacity.trim() === "" ? 0 : Number(capacity);
  const capacityInvalid = !Number.isInteger(capacityValue) || capacityValue < 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || capacityInvalid || pending) return;
    const done = { onSuccess: () => onOpenChange(false) };
    if (room) update.mutate({ id: room.id, data: { name: trimmed, capacity: capacityValue, is_active: active } }, done);
    else create.mutate({ branchId, data: { name: trimmed, capacity: capacityValue || undefined } }, done);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{room ? "Sửa phòng học" : "Thêm phòng học"}</DialogTitle>
          <DialogDescription>Tên phòng không trùng trong cùng chi nhánh.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="room-name">Tên phòng *</Label>
            <Input id="room-name" value={name} maxLength={255} onChange={(e) => setName(e.target.value)} placeholder="VD: P101" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="room-capacity">Sức chứa</Label>
            <Input
              id="room-capacity"
              inputMode="numeric"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="w-32"
              aria-invalid={capacityInvalid}
              aria-describedby={capacityInvalid ? "room-capacity-error" : undefined}
            />
            {capacityInvalid && (
              <p id="room-capacity-error" role="alert" className="text-xs text-destructive">
                Nhập số nguyên dương hoặc để trống nếu không giới hạn.
              </p>
            )}
          </div>
          {room && (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="room-active">Đang hoạt động</Label>
              <Switch id="room-active" checked={active} onCheckedChange={setActive} />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" isLoading={pending} disabled={!trimmed || capacityInvalid || pending}>
              {room ? "Lưu" : "Thêm phòng"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
