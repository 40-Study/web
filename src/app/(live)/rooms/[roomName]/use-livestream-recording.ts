"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { livestreamRecordingService, type RecordingActionStatus } from "@/services/livestream-recording.service";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { deriveRecordingUiState, recordingPollInterval } from "./recording-state";

export const recordingKeys = {
  list: (sessionId: string) => ["livestream-recordings", sessionId] as const,
};

/** Danh sách bản ghi của phiên. `stoppingId` giữ poll dày tới khi Egress chốt xong file. */
export function useLivestreamRecordings(sessionId: string, stoppingId: string | null = null) {
  return useQuery({
    queryKey: recordingKeys.list(sessionId),
    queryFn: () => livestreamRecordingService.list(sessionId),
    enabled: !!sessionId,
    refetchInterval: (query) => recordingPollInterval(query.state.data, stoppingId),
  });
}

/** Điều khiển ghi hình cho host: trạng thái nút + bắt đầu/dừng + câu lỗi tiếng Việt (409/503 hiện rõ). */
export function useRecordingControl(sessionId: string) {
  const qc = useQueryClient();
  const [stoppingId, setStoppingId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<{ recordingId: string; status: RecordingActionStatus } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useLivestreamRecordings(sessionId, stoppingId);
  const latest = list.data?.[0];

  // Egress chốt xong (bản ghi rời trạng thái active) thì thôi giữ "đang dừng".
  if (stoppingId && latest && (latest.id !== stoppingId || latest.status !== "active")) setStoppingId(null);

  const refresh = () => qc.invalidateQueries({ queryKey: recordingKeys.list(sessionId) });

  const start = useMutation({
    mutationFn: () => livestreamRecordingService.start(sessionId),
    onMutate: () => setError(null),
    onSuccess: (res) => setLastAction({ recordingId: res.recording_id, status: res.status }),
    onError: (err) => setError(liveGameErrorMessage(err, "Không bắt đầu ghi hình được, thử lại sau.")),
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
      setError(liveGameErrorMessage(err, "Không dừng ghi hình được, thử lại sau.", "Không có bản ghi nào đang chạy.")),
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
