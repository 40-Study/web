"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { livestreamRecordingService, type RecordingActionStatus } from "@/services/livestream-recording.service";
import { ApiError } from "@/lib/errors";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import {
  currentRecording,
  deriveRecordingUiState,
  RECORDING_ACTIVE_POLL_MS,
  RECORDING_VIEWER_POLL_MS,
  recordingPollInterval,
} from "./recording-state";

/**
 * Nút ghi hình hiện cho mọi TEACHER/SYSTEM_ADMIN (xem canManageLiveRecording) nên người không phải GV của phiên sẽ nhận
 * 403 (NOT_SESSION_HOST hoặc quyền khác): báo một câu rõ ràng thay vì câu quyền chung.
 */
export function recordingErrorMessage(err: unknown, fallback: string, notFound?: string): string {
  if (err instanceof ApiError && err.status === 403) return "Bạn không có quyền ghi hình phiên này.";
  return liveGameErrorMessage(err, fallback, notFound);
}

export const recordingKeys = {
  list: (sessionId: string) => ["livestream-recordings", sessionId] as const,
};

/**
 * Danh sách bản ghi của phiên. Mặc định là nhịp của người xem (30 giây khi đang ghi); người điều khiển truyền
 * `activePollMs` dày hơn, và `stoppingId` giữ nhịp đó tới khi Egress chốt xong file.
 */
export function useLivestreamRecordings(
  sessionId: string,
  options: { stoppingId?: string | null; activePollMs?: number; enabled?: boolean } = {}
) {
  const { stoppingId = null, activePollMs = RECORDING_VIEWER_POLL_MS, enabled = true } = options;
  // Mốc bắt đầu thấy bản đang lưu về (pending) liên tục, để thôi poll dày sau một lúc.
  const pendingSince = useRef<number | null>(null);
  return useQuery({
    queryKey: recordingKeys.list(sessionId),
    queryFn: () => livestreamRecordingService.list(sessionId),
    enabled: !!sessionId && enabled,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.some((r) => r.import_status === "pending")) pendingSince.current ??= Date.now();
      else pendingSince.current = null;
      return recordingPollInterval(data, stoppingId, activePollMs, pendingSince.current);
    },
  });
}

/** Điều khiển ghi hình cho host: trạng thái nút + bắt đầu/dừng + câu lỗi tiếng Việt (409/503 hiện rõ). */
export function useRecordingControl(sessionId: string) {
  const qc = useQueryClient();
  const [stoppingId, setStoppingId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<{ recordingId: string; status: RecordingActionStatus } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useLivestreamRecordings(sessionId, { stoppingId, activePollMs: RECORDING_ACTIVE_POLL_MS });
  const latest = currentRecording(list.data);

  // Egress chốt xong (bản ghi rời trạng thái active) thì thôi giữ "đang dừng".
  if (stoppingId && latest && (latest.id !== stoppingId || latest.status !== "active")) setStoppingId(null);

  const refresh = () => qc.invalidateQueries({ queryKey: recordingKeys.list(sessionId) });

  const start = useMutation({
    mutationFn: () => livestreamRecordingService.start(sessionId),
    onMutate: () => setError(null),
    onSuccess: (res) => setLastAction({ recordingId: res.recording_id, status: res.status }),
    onError: (err) => setError(recordingErrorMessage(err, "Không bắt đầu ghi hình được, thử lại sau.")),
    onSettled: () => void refresh(),
  });

  const stop = useMutation({
    mutationFn: () => livestreamRecordingService.stop(sessionId),
    onMutate: () => setError(null),
    onSuccess: (res) => {
      setLastAction({ recordingId: res.recording_id, status: res.status });
      setStoppingId(res.status === "stopping" ? res.recording_id : null);
      if (res.status === "failed") setError("Bản ghi gặp lỗi khi lưu file. Bản ghi này không xem lại được.");
    },
    onError: (err) =>
      setError(recordingErrorMessage(err, "Không dừng ghi hình được, thử lại sau.", "Không có bản ghi nào đang chạy.")),
    onSettled: () => void refresh(),
  });

  const state = deriveRecordingUiState({
    latest,
    pending: start.isPending ? "start" : stop.isPending ? "stop" : null,
    stoppingId,
    lastAction,
  });

  const toggle = () => {
    if (state === "starting" || state === "stopping") return;
    if (state === "active") stop.mutate();
    else start.mutate();
  };

  return { state, error, toggle, recordings: list };
}
