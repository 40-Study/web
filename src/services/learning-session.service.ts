/**
 * Phiên học + sự kiện hành vi (contract C1, plans/261129-1800-web-gap-fill/contracts.md).
 *
 * - POST /learning-sessions               { lesson_id, client_started_at } → 201 { data: { session_id } }
 * - POST /learning-sessions/:id/events    { events: [...] } (≤ 200/lần)    → 204; nhận cả sendBeacon text/plain
 * - POST /learning-sessions/:id/end                                          → 200 { data: SessionFeedback } (idempotent)
 *
 * Chỉ gửi LOẠI sự kiện + mốc thời gian/vị trí video — không bao giờ gửi nội dung gõ phím (quyền riêng tư).
 * Xác thực: cookie `accessToken` httpOnly như beacon `POST /api/progress` (trình duyệt tự gửi cùng origin).
 */

import { api } from "@/lib/api-client";

export type EngagementEventType =
  | "pause"
  | "play"
  | "seek"
  | "rate_change"
  | "tab_hidden"
  | "tab_visible"
  | "window_blur"
  | "window_focus"
  | "idle_start"
  | "idle_end"
  | "interaction";

export interface EngagementEvent {
  type: EngagementEventType;
  /** ms kể từ `client_started_at` của phiên. */
  at_ms: number;
  position_seconds?: number;
  from_seconds?: number;
  to_seconds?: number;
  rate?: number;
}

export type SessionLabel = "effective" | "distracted" | "superficial" | "abandoned";

export interface SessionSuggestion {
  type: "take_break" | "rewatch";
  from_seconds?: number;
  to_seconds?: number;
  text: string;
}

export interface SessionFeedback {
  session_id: string;
  /** null khi phiên quá ngắn (< 60s) — không hiện điểm. */
  focus_score: number | null;
  label: SessionLabel | null;
  active_seconds: number;
  suggestions: SessionSuggestion[];
  source: "rule_based";
}

/** Giới hạn của backend cho một lần gửi events. */
export const MAX_EVENTS_PER_BATCH = 200;

/** Đường dẫn tuyệt đối theo origin trang — sendBeacon/keepalive không đi qua axios baseURL. */
const BROWSER_API_PREFIX = "/api";

export const learningSessionService = {
  create: (lessonId: string, clientStartedAt: string) =>
    api
      .post<{ data: { session_id: string } }>("/learning-sessions", {
        lesson_id: lessonId,
        client_started_at: clientStartedAt,
      })
      .then((r) => r.data.data.session_id),

  sendEvents: (sessionId: string, events: EngagementEvent[]) =>
    api.post(`/learning-sessions/${sessionId}/events`, { events }).then(() => undefined),

  /**
   * Gửi khi rời trang/ẩn tab. text/plain = "simple request" (contract C1 chấp nhận). Trả `false` khi
   * trình duyệt từ chối xếp hàng (payload quá lớn / không có sendBeacon).
   */
  beaconEvents: (sessionId: string, events: EngagementEvent[]): boolean => {
    if (typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return false;
    const body = new Blob([JSON.stringify({ events })], { type: "text/plain;charset=UTF-8" });
    return navigator.sendBeacon(`${BROWSER_API_PREFIX}/learning-sessions/${sessionId}/events`, body);
  },

  end: (sessionId: string) =>
    api
      .post<{ data: SessionFeedback }>(`/learning-sessions/${sessionId}/end`)
      .then((r) => r.data.data),

  /** Kết thúc khi trang đang đóng: `keepalive` giữ request sống sau khi tab đóng; bỏ qua kết quả. */
  endKeepalive: (sessionId: string): void => {
    if (typeof fetch !== "function") return;
    void fetch(`${BROWSER_API_PREFIX}/learning-sessions/${sessionId}/end`, {
      method: "POST",
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => {});
  },
};
