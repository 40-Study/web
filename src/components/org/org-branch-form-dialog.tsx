"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateOrgBranch, useUpdateOrgBranch } from "@/hooks/queries/use-org-branches";
import type { OrgBranch } from "@/services/org-facility.service";

interface OrgBranchFormDialogProps {
  orgId: string;
  /** Có = sửa chi nhánh này; vắng = thêm mới. */
  branch?: OrgBranch;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Thêm / sửa chi nhánh (tên, địa chỉ; khi sửa còn bật/tắt hoạt động). Lỗi backend (tên trùng...) hiện bằng toast, hộp giữ nguyên. */
export function OrgBranchFormDialog({ orgId, branch, open, onOpenChange }: OrgBranchFormDialogProps) {
  const create = useCreateOrgBranch(orgId);
  const update = useUpdateOrgBranch(orgId);
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [active, setActive] = useState(branch?.is_active ?? true);
  const pending = create.isPending || update.isPending;
  const trimmed = name.trim();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || pending) return;
    const done = { onSuccess: () => onOpenChange(false) };
    if (branch) update.mutate({ id: branch.id, data: { name: trimmed, address: address.trim(), is_active: active } }, done);
    else create.mutate({ name: trimmed, address: address.trim() || undefined }, done);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{branch ? "Sửa chi nhánh" : "Thêm chi nhánh"}</DialogTitle>
          <DialogDescription>Chi nhánh là cơ sở học của tổ chức; các phòng học thuộc về chi nhánh.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="branch-name">Tên chi nhánh *</Label>
            <Input id="branch-name" value={name} maxLength={255} onChange={(e) => setName(e.target.value)} placeholder="VD: Cơ sở Cầu Giấy" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="branch-address">Địa chỉ</Label>
            <Input id="branch-address" value={address} maxLength={500} onChange={(e) => setAddress(e.target.value)} />
          </div>
          {branch && (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="branch-active">Đang hoạt động</Label>
              <Switch id="branch-active" checked={active} onCheckedChange={setActive} />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" isLoading={pending} disabled={!trimmed || pending}>
              {branch ? "Lưu" : "Thêm chi nhánh"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
