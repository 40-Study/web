"use client";

import { createContext, useContext } from "react";

/**
 * Thao tác kiểm duyệt của giáo viên trong phòng live, truyền qua context để danh sách người tham gia (nằm sâu trong
 * VideoTab → ngăn bên) gọi được mà không phải luồn prop qua từng tầng. Học sinh không có provider → `null`, nút ẩn.
 */
export interface LiveModeration {
  /** Tắt mic một người (identity LiveKit = user id). Server chỉ tắt track đang phát, họ tự bật lại được. */
  muteParticipant: (identity: string) => Promise<void>;
}

const LiveModerationContext = createContext<LiveModeration | null>(null);

export const LiveModerationProvider = LiveModerationContext.Provider;

export function useLiveModeration(): LiveModeration | null {
  return useContext(LiveModerationContext);
}

/** Topic data channel server gửi riêng một người khi giáo viên tắt mic họ (backend `liveModerationTopic`). */
export const LIVE_MODERATION_TOPIC = "moderation";

/**
 * Gói tin "bạn bị tắt mic" chỉ hợp lệ khi do SERVER gửi (không có người gửi): học sinh khác cũng publish được lên topic
 * này nên gói có `from` là giả mạo, bỏ qua.
 */
export function isServerMicMutedNotice(payload: Uint8Array, from: unknown): boolean {
  if (from) return false;
  try {
    const data = JSON.parse(new TextDecoder().decode(payload)) as { type?: unknown };
    return data?.type === "mic_muted";
  } catch {
    return false;
  }
}
