"use client";

import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { Label } from '@/components/ui/label';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/errors";
import { HAS_VIETNAMESE_DIACRITICS } from "@/lib/error-messages";
import { LIVE_GAME_ERROR_MESSAGES, liveGameErrorCode, liveGameErrorMessage } from "@/lib/live-game-errors";
import { recordingKeys } from "@/app/(live)/rooms/[roomName]/use-livestream-recording";
import { livestreamRecordingService } from "@/services/livestream-recording.service";

/**
 * Câu lỗi của thao tác bản ghi ngoài. Lỗi 4xx của nhóm API này để mã ở `message` của ApiError (field `error`), còn lý do
 * cụ thể tiếng Việt nằm ở `message` của body (vd. "host không được phép", "chỉ thêm bản ghi cho buổi học đã kết thúc"):
 * ưu tiên câu đó, không có thì dịch theo mã.
 */
export function externalRecordingErrorMessage(error: unknown, fallback: string): string {
  const bodyMessage = error instanceof ApiError ? error.responseBody?.message : undefined;
  if (typeof bodyMessage === "string" && HAS_VIETNAMESE_DIACRITICS.test(bodyMessage)) return bodyMessage;
  // 429 nghiệp vụ (RECORDING_IMPORT_BUSY) đi qua RateLimitError: câu tiếng Việt của backend nằm ở message, không ở body.
  // 5xx bỏ qua vì message đã bị thay bằng câu chung (để bảng mã dịch RECORDING_UNAVAILABLE).
  if (error instanceof ApiError && error.status < 500 && HAS_VIETNAMESE_DIACRITICS.test(error.message)) return error.message;
  // Backend cũ trả LIVESTREAM_STATE_CONFLICT cho "buổi chưa kết thúc"; câu chung của mã đó nói về ghi hình trong phòng
  // ("Chỉ ghi hình được khi buổi học đang diễn ra"), sai ngữ cảnh thao tác bản ghi từ link.
  if (liveGameErrorCode(error) === "LIVESTREAM_STATE_CONFLICT") return LIVE_GAME_ERROR_MESSAGES.RECORDING_SESSION_NOT_ENDED;
  return liveGameErrorMessage(error, fallback, "Không tìm thấy buổi học hoặc bản ghi.");
}

/** Chỉ nhận link https như backend; backend vẫn kiểm lại (host được phép, IP nội bộ) và trả 400 kèm lý do. */
export function isHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:";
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
  type Field = "url" | "part" | "minutes";
  const [localError, setLocalError] = useState<{ field: Field; message: string } | null>(null);
  /** Gõ lại thì bỏ thông báo cũ ("Đã thêm bản ghi." hoặc lỗi lần trước). */
  const change = (setter: (v: string) => void) => (e: ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    setLocalError(null);
    if (add.isSuccess || add.isError) add.reset();
  };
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
    if (!isHttpsUrl(url)) return setLocalError({ field: "url", message: "Nhập link bắt đầu bằng https://." });
    // Cùng giới hạn với backend: phần 1..100, thời lượng 0..86400 giây (24 giờ).
    if (part.trim() && !(Number.isInteger(Number(part)) && Number(part) >= 1 && Number(part) <= 100)) {
      return setLocalError({ field: "part", message: "Số phần phải là số nguyên từ 1 đến 100." });
    }
    if (minutes.trim() && !(Number(minutes) >= 0 && Number(minutes) <= 1440)) {
      return setLocalError({ field: "minutes", message: "Thời lượng phải từ 0 đến 1440 phút." });
    }
    setLocalError(null);
    add.mutate();
  };

  const error =
    localError?.message ?? (add.isError ? externalRecordingErrorMessage(add.error, "Không thêm được bản ghi, thử lại sau.") : null);
  // Lỗi của backend về link (RECORDING_URL_INVALID) gắn vào ô link; lỗi khác chỉ mô tả chung cho cả form.
  const urlRejected = add.error instanceof ApiError && liveGameErrorCode(add.error) === "RECORDING_URL_INVALID";
  const invalidField: Field | null = localError?.field ?? (urlRejected ? "url" : null);
  const errorId = `${ids}-error`;
  const fieldA11y = (field: Field) => ({
    "aria-invalid": invalidField === field || undefined,
    "aria-describedby": error ? errorId : undefined,
  });
  return (
    <form onSubmit={submit} className="rounded-lg border border-border bg-card p-3" aria-label="Thêm bản ghi từ link" noValidate>
      <p className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
        <Link2 className="h-4 w-4" aria-hidden="true" /> Thêm bản ghi từ link
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Label htmlFor={`${ids}-url`} className="min-w-0 flex-1 text-xs text-muted-foreground">
          Link bản ghi
          <Input
            id={`${ids}-url`}
            type="url"
            inputMode="url"
            placeholder="https://..."
            value={url}
            onChange={change(setUrl)}
            {...fieldA11y("url")}
            className="mt-1"
          />
        </Label>
        <Label htmlFor={`${ids}-part`} className="text-xs text-muted-foreground sm:w-28">
          Phần (tuỳ chọn)
          <Input
            id={`${ids}-part`}
            type="number"
            min={1}
            max={100}
            step={1}
            value={part}
            onChange={change(setPart)}
            {...fieldA11y("part")}
            className="mt-1"
          />
        </Label>
        <Label htmlFor={`${ids}-minutes`} className="text-xs text-muted-foreground sm:w-32">
          Thời lượng (phút, tuỳ chọn)
          <Input
            id={`${ids}-minutes`}
            type="number"
            min={0}
            max={1440}
            step="any"
            value={minutes}
            onChange={change(setMinutes)}
            {...fieldA11y("minutes")}
            className="mt-1"
          />
        </Label>
        <Button type="submit" isLoading={add.isPending} className="shrink-0">
          Thêm bản ghi
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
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
