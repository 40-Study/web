"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { recordingKeys } from "@/app/(live)/rooms/[roomName]/use-livestream-recording";
import { externalRecordingErrorMessage } from "@/components/meet/external-recording-teacher-tools";
import { formatVnDateTime } from "@/lib/vn-datetime";
import {
  isDeletableExternalRecording,
  livestreamRecordingService,
  type LivestreamRecording,
} from "@/services/livestream-recording.service";

/**
 * GV/quản trị xoá một bản ghi thêm từ link (vd. dán nhầm link, hoặc buổi đã đủ số bản ghi từ link cho phép). Hỏi xác
 * nhận trước; lỗi của backend (đang lưu về, lớp đã lưu trữ...) hiện nguyên câu tiếng Việt. Xoá xong tải lại danh sách.
 */
export function DeleteExternalRecordingAction({ sessionId, rec }: { sessionId: string; rec: LivestreamRecording }) {
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => livestreamRecordingService.deleteExternal(sessionId, rec.id),
    onSuccess: () => setConfirming(false),
    // Lỗi 409 (đang lưu, lớp lưu trữ) cũng có thể là danh sách đã cũ: tải lại để thấy trạng thái thật.
    onSettled: () => void qc.invalidateQueries({ queryKey: recordingKeys.list(sessionId) }),
  });
  if (!isDeletableExternalRecording(rec)) return null;

  const imported = rec.import_status === "done";
  return (
    <div className="mt-2">
      <Button
        size="sm"
        variant="ghost"
        className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
        onClick={() => {
          remove.reset();
          setConfirming(true);
        }}
        aria-label={`Xoá bản ghi bắt đầu ${formatVnDateTime(rec.started_at)}`}
      >
        <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" /> Xoá
      </Button>
      {!confirming && remove.isError && (
        <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
          {externalRecordingErrorMessage(remove.error, "Không xoá được bản ghi, thử lại sau.")}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setConfirming(false);
        }}
        title="Xoá bản ghi này?"
        description={
          <>
            Bản ghi bắt đầu {formatVnDateTime(rec.started_at)} sẽ bị xoá khỏi buổi học, học viên không xem được nữa.
            {imported ? " Tệp đã lưu về hệ thống cũng bị xoá." : ""}
            {remove.isError && (
              <span role="alert" className="mt-2 block text-red-600 dark:text-red-400">
                {externalRecordingErrorMessage(remove.error, "Không xoá được bản ghi, thử lại sau.")}
              </span>
            )}
          </>
        }
        confirmLabel="Xoá bản ghi"
        cancelLabel="Giữ lại"
        destructive
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
