"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type PendingRemoval = { kind: "teacher" | "student"; id: string; name: string };

/** Hai hộp xác nhận của trang lớp: lưu trữ lớp, gỡ giảng viên/học viên khỏi lớp. */
export function ClassManageConfirmDialogs({
  archiving,
  onArchivingChange,
  archivePending,
  onArchive,
  removal,
  onRemovalCancel,
  removalPending,
  onRemoveConfirm,
}: {
  archiving: boolean;
  onArchivingChange: (open: boolean) => void;
  archivePending: boolean;
  onArchive: () => void;
  removal: PendingRemoval | null;
  onRemovalCancel: () => void;
  removalPending: boolean;
  onRemoveConfirm: () => void;
}) {
  return (
    <>
      <Dialog open={archiving} onOpenChange={onArchivingChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lưu trữ lớp này?</DialogTitle>
            <DialogDescription>
              Lớp sẽ chuyển sang trạng thái đã lưu trữ và không còn hoạt động. Dữ liệu điểm số, điểm danh và học viên vẫn được giữ lại.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => onArchivingChange(false)}>
              Huỷ
            </Button>
            <Button
              disabled={archivePending}
              onClick={onArchive}
            >
              Lưu trữ lớp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={removal !== null} onOpenChange={(open) => !open && onRemovalCancel()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{removal?.kind === "teacher" ? "Gỡ giảng viên khỏi lớp?" : "Gỡ học viên khỏi lớp?"}</DialogTitle>
            <DialogDescription>{removal?.name} sẽ không còn trong lớp này.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={onRemovalCancel}>
              Huỷ
            </Button>
            <Button variant="destructive" onClick={onRemoveConfirm} disabled={removalPending}>
              Gỡ khỏi lớp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
