"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { recordingKeys } from "@/app/(live)/rooms/[roomName]/use-livestream-recording";
import { externalRecordingErrorMessage } from "@/components/meet/external-recording-teacher-tools";
import {
  livestreamRecordingService,
  recordingSource,
  type LivestreamRecording,
} from "@/services/livestream-recording.service";

/**
 * GV lưu một bản ghi link ngoài về hệ thống (link ngoài có thể hết hạn). Việc lưu chạy nền: danh sách poll dày khi có
 * bản đang `pending` (recordingPollInterval) nên trạng thái tự chuyển sang xong/lỗi. Lưu xong thì backend trả
 * `source: "hosted"` (chip "Đã lưu trên hệ thống") nên ở đây không còn thao tác. Thất bại thì hiện lý do backend gửi
 * (`import_error`, chỉ có với người quản lý); không có thì câu chung.
 */
export function ImportExternalRecordingAction({ sessionId, rec }: { sessionId: string; rec: LivestreamRecording }) {
  const qc = useQueryClient();
  const importRec = useMutation({
    mutationFn: () => livestreamRecordingService.importExternal(sessionId, rec.id),
    // Hiện "đang lưu về" ngay, không chờ lần tải lại danh sách (tránh nút "Lưu về hệ thống" hiện lại một nhịp).
    onSuccess: (res) =>
      qc.setQueryData<LivestreamRecording[]>(recordingKeys.list(sessionId), (old) =>
        old?.map((r) => (r.id === res.recording_id ? { ...r, import_status: res.import_status } : r))
      ),
    onSettled: () => void qc.invalidateQueries({ queryKey: recordingKeys.list(sessionId) }),
  });
  if (recordingSource(rec) !== "external") return null;
  if (rec.import_status === "pending") {
    return (
      <p role="status" className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Đang lưu về hệ thống…
      </p>
    );
  }
  const failed = rec.import_status === "failed";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {/* Trạng thái lưu (không phải phản hồi tức thì) nên không dùng role=alert: nhiều dòng lỗi sẽ bị đọc dồn khi mở trang. */}
      {failed && (
        <p className="text-xs text-red-600 dark:text-red-400">
          {rec.import_error?.trim()
            ? `Lưu về thất bại: ${rec.import_error.trim()}`
            : "Lưu về hệ thống thất bại (link có thể đã hết hạn hoặc quá lớn)."}
        </p>
      )}
      <Button size="sm" variant="outline" isLoading={importRec.isPending} onClick={() => importRec.mutate()}>
        {failed ? "Thử lưu lại" : "Lưu về hệ thống"}
      </Button>
      {importRec.isError && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {externalRecordingErrorMessage(importRec.error, "Không bắt đầu lưu được, thử lại sau.")}
        </p>
      )}
    </div>
  );
}
