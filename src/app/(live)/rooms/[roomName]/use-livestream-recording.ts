"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { livestreamRecordingService, type RecordingActionStatus } from "@/services/livestream-recording.service";
import { ApiError } from "@/lib/errors";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import {
  currentRecording,
  trackPendingSince,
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
  /** `can_manage` của lần tải danh sách gần nhất (ghi cùng lúc với `list`, không tự gọi API). */
  canManage: (sessionId: string) => ["livestream-recordings", sessionId, "can-manage"] as const,
  /** `recording_available` của lần tải danh sách gần nhất (cũng ghi cùng `list`). */
  available: (sessionId: string) => ["livestream-recordings", sessionId, "available"] as const,
};

/**
 * Backend có trả `can_manage` không, và giá trị là gì; undefined khi backend cũ không trả (nơi dùng rơi về vai trò).
 * Chỉ đọc cache do `useLivestreamRecordings` ghi, không tự gọi API.
 */
export function useRecordingsCanManage(sessionId: string): boolean | undefined {
  const { data } = useQuery({
    queryKey: recordingKeys.canManage(sessionId),
    queryFn: () => ({ canManage: undefined as boolean | undefined }),
    enabled: false,
    staleTime: Infinity,
  });
  return data?.canManage;
}

/**
 * Máy chủ có ghi hình trong phòng được không (LiveKit Egress đã bật): false thì khoá nút ghi; undefined khi chưa tải
 * xong hoặc backend cũ không trả (giữ nút như cũ, lỗi 503 vẫn được báo khi bấm). Chỉ đọc cache do
 * `useLivestreamRecordings` ghi.
 */
export function useRecordingAvailable(sessionId: string): boolean | undefined {
  const { data } = useQuery({
    queryKey: recordingKeys.available(sessionId),
    queryFn: () => ({ available: undefined as boolean | undefined }),
    enabled: false,
    staleTime: Infinity,
  });
  return data?.available;
}

/**
 * Danh sách bản ghi của phiên. Mặc định là nhịp của người xem (30 giây khi đang ghi); người điều khiển truyền
 * `activePollMs` dày hơn, và `stoppingId` giữ nhịp đó tới khi Egress chốt xong file.
 */
export function useLivestreamRecordings(
  sessionId: string,
  options: { stoppingId?: string | null; activePollMs?: number; enabled?: boolean } = {}
) {
  const { stoppingId = null, activePollMs = RECORDING_VIEWER_POLL_MS, enabled = true } = options;
  // Mốc bắt đầu thấy từng bản đang lưu về (pending), để thôi poll dày cho bản đã chờ lâu.
  const pendingSince = useRef(new Map<string, number>());
  const qc = useQueryClient();
  return useQuery({
    queryKey: recordingKeys.list(sessionId),
    // Cache danh sách vẫn là mảng (mọi nơi khác dùng thẳng); `can_manage` ghi sang key riêng.
    queryFn: async () => {
      const { recordings, canManage, recordingAvailable } = await livestreamRecordingService.listWithMeta(sessionId);
      qc.setQueryData(recordingKeys.canManage(sessionId), { canManage });
      qc.setQueryData(recordingKeys.available(sessionId), { available: recordingAvailable });
      return recordings;
    },
    enabled: !!sessionId && enabled,
    refetchInterval: (query) => {
      const data = query.state.data;
      return recordingPollInterval(data, stoppingId, activePollMs, trackPendingSince(data, pendingSince.current));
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
  const available = useRecordingAvailable(sessionId);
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

  // Máy chủ chưa bật ghi hình: không cho bắt đầu (vẫn cho dừng nếu bằng cách nào đó còn bản đang ghi).
  const unavailable = available === false && state !== "active" && state !== "stopping";

  const toggle = () => {
    if (state === "starting" || state === "stopping") return;
    if (unavailable) return;
    if (state === "active") stop.mutate();
    else start.mutate();
  };

  return { state, error, toggle, unavailable, recordings: list };
}
