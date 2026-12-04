"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error-messages";

interface HostLeaveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Kết thúc buổi cho cả phòng (API kết thúc buổi live); lỗi thì ném ra để hộp thoại báo và giữ nguyên. */
  onEndSession: () => Promise<void>;
  /** Rời phòng nhưng phòng vẫn chạy: giáo viên vào lại được. */
  onLeaveOnly: () => void;
  /** Sau khi kết thúc buổi xong: rời trang phòng. */
  onEnded: () => void;
}

/**
 * Giáo viên (host) bấm "Rời phòng": hỏi kết thúc buổi cho cả lớp hay chỉ rời. Trước đây rời thẳng và phòng chạy tiếp tới khi
 * hết hạn, học viên vẫn ở trong phòng không có giáo viên. Học viên không đi qua hộp này.
 */
export function HostLeaveDialog({ open, onOpenChange, onEndSession, onLeaveOnly, onEnded }: HostLeaveDialogProps) {
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function endSession() {
    if (ending) return;
    setEnding(true);
    setError(null);
    try {
      await onEndSession();
      onEnded();
    } catch (e) {
      setError(getErrorMessage(e));
      setEnding(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (ending) return;
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Rời phòng học?</AlertDialogTitle>
          <AlertDialogDescription>
            Kết thúc buổi học để đóng phòng cho cả lớp, hoặc chỉ rời phòng: phòng vẫn mở và bạn có thể vào lại.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter className="gap-2 sm:flex-wrap">
          <AlertDialogCancel disabled={ending}>Huỷ</AlertDialogCancel>
          <Button type="button" variant="outline" disabled={ending} onClick={onLeaveOnly}>
            Chỉ rời phòng
          </Button>
          <Button type="button" variant="destructive" isLoading={ending} loadingText="Đang kết thúc…" onClick={() => void endSession()}>
            Kết thúc buổi học
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
