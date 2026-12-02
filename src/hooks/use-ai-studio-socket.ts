/**
 * Socket nhận timeline "thinking" của AI Studio (sự kiện `ai_studio.thinking`, backend gửi tới mọi kết nối của
 * giáo viên — tương tự luồng conversation.thinking qua notiz của AIZ). Chỉ mở khi trang AI Studio đang mở.
 * Mất socket không làm hỏng lượt tạo: kết quả cuối vẫn về qua HTTP kèm timeline đã gom.
 */
import { useEffect, useRef } from "react";
import { useAuthStore } from "@/stores/auth.store";
import { getWsUrl } from "@/lib/ws-url";
import { parseThinkingEvent, type ThinkingEventInput } from "@/lib/open-design/thinking";

export const AI_STUDIO_THINKING_EVENT = "ai_studio.thinking";

export function useAiStudioSocket(onEvent: (event: ThinkingEventInput) => void) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) return;
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let ping: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;
    let closed = false;

    const connect = () => {
      const url = getWsUrl();
      if (!url || closed) return;
      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }
      ws.onopen = () => {
        attempts = 0;
        ping = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event: "ping" }));
        }, 30000);
      };
      ws.onmessage = (message) => {
        try {
          const parsed = JSON.parse(message.data) as { event?: string; payload?: unknown };
          if (parsed.event !== AI_STUDIO_THINKING_EVENT) return;
          // Khung sai kiểu bị bỏ ở đây, không đi vào timeline hay localStorage.
          const event = parseThinkingEvent(parsed.payload);
          if (event) handler.current(event);
        } catch {
          /* bỏ qua khung không phải JSON */
        }
      };
      ws.onclose = () => {
        if (ping) clearInterval(ping);
        ws = null;
        if (!closed && useAuthStore.getState().isAuthenticated && attempts < 6) {
          retry = setTimeout(connect, Math.min(1000 * 2 ** attempts++, 20000));
        }
      };
    };
    connect();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      if (ping) clearInterval(ping);
      if (ws) {
        ws.onclose = null;
        ws.close(1000, "AI Studio closed");
      }
    };
  }, [isAuthenticated]);
}
