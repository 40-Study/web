"use client";

import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/errors";
import { HAS_VIETNAMESE_DIACRITICS } from "@/lib/error-messages";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { recordingKeys } from "@/app/(live)/rooms/[roomName]/use-livestream-recording";
import {
  livestreamRecordingService,
  recordingSource,
  type LivestreamRecording,
} from "@/services/livestream-recording.service";

/**
 * Câu lỗi của thao tác bản ghi ngoài. Lỗi 4xx của nhóm API này để mã ở `message` của ApiError (field `error`), còn lý do
 * cụ thể tiếng Việt nằm ở `message` của body (vd. "host không được phép", "chỉ thêm bản ghi cho buổi học đã kết thúc"):
 * ưu tiên câu đó, không có thì dịch theo mã.
 */
export function externalRecordingErrorMessage(error: unknown, fallback: string): string {
  const bodyMessage = error instanceof ApiError ? error.responseBody?.message : undefined;
  if (typeof bodyMessage === "string" && HAS_VIETNAMESE_DIACRITICS.test(bodyMessage)) return bodyMessage;
  return liveGameErrorMessage(error, fallback, "Không tìm thấy buổi học hoặc bản ghi.");
}

/** Chỉ nhận link http(s); backend vẫn kiểm lại (host cho phép, định dạng) và trả 400 kèm lý do. */
export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * GV thêm bản ghi của buổi ĐÃ KẾT THÚC từ một link ngoài (vd. bản ghi do nền tảng khác lưu). Số phần để trống thì
 * backend tự xếp theo thời gian. Lỗi kiểm tra của backend (link không hợp lệ, buổi chưa kết thúc...) hiện nguyên câu.
 */
export function AddExternalRecordingForm({ sessionId }: { sessionId: string }) {
  const qc = useQueryClient();
  const ids = useId();
  const [url, setUrl] = useState("");
  const [part, setPart] = useState("");
  const [minutes, setMinutes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: () =>
      livestreamRecordingService.addExternal(sessionId, {
        url: url.trim(),
        ...(part.trim() ? { part: Number(part) } : {}),
        ...(minutes.trim() ? { duration_seconds: Math.round(Number(minutes) * 60) } : {}),
      }),
    onSuccess: () => {
      setUrl("");
      setPart("");
      setMinutes("");
      void qc.invalidateQueries({ queryKey: recordingKeys.list(sessionId) });
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (add.isPending) return;
    if (!isHttpUrl(url)) return setLocalError("Nhập link bắt đầu bằng http:// hoặc https://.");
    // Cùng giới hạn với backend: phần 1..100, thời lượng 0..86400 giây (24 giờ).
    if (part.trim() && !(Number.isInteger(Number(part)) && Number(part) >= 1 && Number(part) <= 100)) {
      return setLocalError("Số phần phải là số nguyên từ 1 đến 100.");
    }
    if (minutes.trim() && !(Number(minutes) >= 0 && Number(minutes) <= 1440)) {
      return setLocalError("Thời lượng phải từ 0 đến 1440 phút.");
    }
    setLocalError(null);
    add.mutate();
  };

  const error = localError ?? (add.isError ? externalRecordingErrorMessage(add.error, "Không thêm được bản ghi, thử lại sau.") : null);
  return (
    <form onSubmit={submit} className="rounded-lg border border-border bg-card p-3" aria-label="Thêm bản ghi từ link" noValidate>
      <p className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
        <Link2 className="h-4 w-4" aria-hidden="true" /> Thêm bản ghi từ link
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label htmlFor={`${ids}-url`} className="min-w-0 flex-1 text-xs text-muted-foreground">
          Link bản ghi
          <Input
            id={`${ids}-url`}
            type="url"
            inputMode="url"
            placeholder="https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-invalid={!!error || undefined}
            className="mt-1"
          />
        </label>
        <label htmlFor={`${ids}-part`} className="text-xs text-muted-foreground sm:w-28">
          Phần (tuỳ chọn)
          <Input
            id={`${ids}-part`}
            type="number"
            min={1}
            max={100}
            step={1}
            value={part}
            onChange={(e) => setPart(e.target.value)}
            className="mt-1"
          />
        </label>
        <label htmlFor={`${ids}-minutes`} className="text-xs text-muted-foreground sm:w-32">
          Thời lượng, phút (tuỳ chọn)
          <Input
            id={`${ids}-minutes`}
            type="number"
            min={0}
            max={1440}
            step="any"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className="mt-1"
          />
        </label>
        <Button type="submit" isLoading={add.isPending} className="shrink-0">
          Thêm bản ghi
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {add.isSuccess && !error && (
        <p role="status" className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">
          Đã thêm bản ghi.
        </p>
      )}
    </form>
  );
}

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
      {failed && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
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
