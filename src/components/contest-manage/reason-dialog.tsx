"use client";

/**
 * Hộp thoại nhập lý do (từ chối / huỷ cuộc thi). Backend trim rồi kiểm 1..1000 ký tự
 * (REASON_REQUIRED / REASON_TOO_LONG). Dialog dùng chung `review-dialogs.tsx` gắn cứng nhãn
 * "Lý do từ chối" nên không dùng lại được cho "huỷ".
 */

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const CONTEST_REASON_MAX_LEN = 1000;

interface ReasonDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  fieldLabel: string;
  submitLabel: string;
  isPending?: boolean;
  onSubmit: (reason: string) => void;
  onClose: () => void;
}

export function ReasonDialog({ open, onClose, ...rest }: ReasonDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {/* Body chỉ mount khi mở → mỗi lần mở bắt đầu từ ô trống. */}
      {open && <ReasonBody onClose={onClose} {...rest} />}
    </Dialog>
  );
}

function ReasonBody({
  title,
  description,
  fieldLabel,
  submitLabel,
  isPending,
  onSubmit,
  onClose,
}: Omit<ReasonDialogProps, "open">) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const canSubmit = trimmed.length > 0 && trimmed.length <= CONTEST_REASON_MAX_LEN;

  return (
    <DialogContent data-testid="reason-dialog">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      <div className="mt-4 text-sm">
        <Label htmlFor="contest-reason" className="mb-1 block font-medium text-foreground leading-normal">
          {fieldLabel} <span className="text-red-500">*</span>
        </Label>
        <Textarea
          id="contest-reason"
          data-testid="reason-input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={CONTEST_REASON_MAX_LEN}
          rows={4}
        />
        <p className="mt-1 text-right text-xs text-muted-foreground">
          {reason.length}/{CONTEST_REASON_MAX_LEN}
        </p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button
          variant="destructive"
          disabled={!canSubmit}
          isLoading={isPending}
          onClick={() => canSubmit && onSubmit(trimmed)}
          data-testid="reason-submit"
        >
          {submitLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
