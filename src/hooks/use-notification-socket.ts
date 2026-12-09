/**
 * WebSocket hook for real-time notifications
 * Connects to backend WebSocket endpoint for push notifications
 */

import { useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/auth.store";
import { getWsUrl } from "@/lib/ws-url";
import { getNotificationHref, isFriendNotification } from "@/lib/notification-route";
import { isPaymentShownInDialog } from "@/lib/payment-status-events";
import { normalizeRole } from "@/lib/routes";
import { classScheduleKeys } from "./queries/use-class-schedule";
import { handlePaymentStatusMessage } from "./payment-status-socket-handler";
import { friendKeys } from "./queries/use-friends";
import { liveSessionKeys } from "./queries/use-live-sessions";
import { conversationKeys } from "./queries/use-conversations";
import { notificationKeys } from "./queries/use-notifications";

interface WebSocketMessage {
  event: string;
  payload?: unknown;
}

interface NotificationPayload {
  id: string;
  title: string;
  content: string;
  notification_type: string;
  reference_type?: string;
  reference_id?: string;
  data?: Record<string, unknown> | null;
  created_at: string;
}

/**
 * Thông báo về một buổi live trong khi người dùng đang ở chính phòng đó (vd. giáo viên vừa bấm "Dạy ngay" nhận
 * "Phòng học đã mở… Bấm để vào lớp"): không cần toast, chỉ làm mới dữ liệu.
 */
export function isInsideNotifiedRoom(payload: { reference_type?: string; reference_id?: string }): boolean {
  if (payload.reference_type !== "livestream" || !payload.reference_id || typeof window === "undefined") return false;
  return window.location.pathname === `/rooms/${payload.reference_id}`;
}

export function useNotificationSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const maxReconnectAttempts = 5;

  const { isAuthenticated, activeRole, user } = useAuthStore();
  // Đọc vai qua ref: đổi vai không được dựng lại callback (kéo theo kết nối lại WebSocket).
  const roleRef = useRef(activeRole);
  roleRef.current = activeRole;
  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;
  const queryClient = useQueryClient();

  const handleNotification = useCallback(
    (payload: NotificationPayload) => {
      // Thông báo bạn bè/nhóm có đích riêng (lib/notification-route); loại cũ dùng reference_type.
      const href = getNotificationHref(payload, normalizeRole(roleRef.current), userIdRef.current);
      // Hộp thanh toán của chính khoản này đang mở hoặc vừa hiện màn thành công (rồi tự đóng): không bật thêm toast trùng.
      const shownInDialog =
        (payload.notification_type === "payment_success" && isPaymentShownInDialog(payload.reference_id)) ||
        isInsideNotifiedRoom(payload);
      // Show toast notification with icon based on type
      if (!shownInDialog) toast(payload.title, {
        description: payload.content,
        duration: 5000,
        action: payload.reference_type || href
          ? {
              label: payload.reference_type === "livestream" ? "Vào lớp" : payload.notification_type === "lesson_reminder" ? "Xem lịch" : "Xem",
              onClick: () => {
                if (href) {
                  window.location.href = href;
                } else if (payload.reference_type === "course") {
                  window.location.href = `/courses/${payload.reference_id}`;
                } else if (payload.reference_type === "class") {
                  window.location.href = `/classes/${payload.reference_id}`;
                } else if (payload.reference_type === "assignment") {
                  window.location.href = `/assignments/${payload.reference_id}`;
                }
              },
            }
          : undefined,
      });

      // Invalidate notification queries to refresh the list and count
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      if (payload.reference_type === "livestream") {
        queryClient.invalidateQueries({ queryKey: liveSessionKeys.all });
        // "Phòng đã mở": buổi lớp trên lịch vừa có phòng live (livestream_session_id), làm mới để hiện "Vào phòng".
        queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
      }
      // Lời mời mới / vừa được chấp nhận: làm mới badge lời mời và danh sách bạn.
      if (isFriendNotification(payload.notification_type)) {
        queryClient.invalidateQueries({ queryKey: friendKeys.all });
      }
    },
    [queryClient]
  );

  const connect = useCallback(() => {
    if (!isAuthenticated || wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    const wsUrl = getWsUrl();
    if (!wsUrl) return;

    try {
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log("[WS] Connected to notification socket");
        reconnectAttemptsRef.current = 0;

        // Subscribe to personal notification channel
        ws.send(JSON.stringify({
          event: "subscribe",
          payload: { channel: "notifications" }
        }));
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);

          switch (message.event) {
            case "notification":
              if (message.payload) {
                handleNotification(message.payload as NotificationPayload);
              }
              break;
            case "payment_status":
              // Khoản chuyển khoản vừa được xác nhận: hộp thanh toán đang mở chuyển màn ngay, dữ liệu liên quan làm mới.
              handlePaymentStatusMessage(queryClient, message.payload);
              break;
            case "live_session_ended":
              // Buổi live vừa kết thúc: làm mới lịch/phiên live ngay để học viên (staleTime 30 giây, không tự tải lại khi quay lại
              // tab) không còn thấy nút "Vào phòng" của buổi đã đóng.
              queryClient.invalidateQueries({ queryKey: liveSessionKeys.all });
              queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
              break;
            case "pong":
              // Heartbeat response
              break;
            case "conversation_new_message":
              // Tin mới của một hội thoại (gói nhẹ tới kênh user): làm mới danh sách hội thoại và số tin chưa đọc ngay
              // để badge "Tin nhắn" ở menu không phải chờ lượt tải lại định kỳ. Nội dung tin do khung chat tự nhận.
              queryClient.invalidateQueries({ queryKey: conversationKeys.list() });
              queryClient.invalidateQueries({ queryKey: conversationKeys.unread() });
              break;
            case "user_online":
            case "user_offline":
              // Trạng thái trực tuyến phát cho mọi kết nối; giao diện chưa có chỗ hiển thị nên bỏ qua, không ghi log "unknown".
              break;
            case "conversation_created":
              // DM mới tạo (người còn lại): hội thoại mới xuất hiện trong danh sách.
              queryClient.invalidateQueries({ queryKey: conversationKeys.list() });
              break;
            case "conversation_blocked_changed":
              // Backend gửi sự kiện theo NGƯỜI DÙNG tới mọi kết nối của họ, nên socket thông báo này cũng nhận
              // bản sao; khung chat (use-conversation-socket) mới là nơi xử lý. Bỏ qua, không ghi log "unknown".
              break;
            default:
              console.log("[WS] Unknown event:", message.event);
          }
        } catch (error) {
          console.error("[WS] Failed to parse message:", error);
        }
      };

      ws.onclose = (event) => {
        console.log("[WS] Connection closed:", event.code, event.reason);
        wsRef.current = null;

        // Attempt to reconnect with exponential backoff.
        // Đọc phiên từ store tại thời điểm đóng, KHÔNG dùng `isAuthenticated` của closure: closure này
        // sinh ra lúc còn đăng nhập nên luôn thấy true, và socket vừa bị đóng do đăng xuất sẽ tự nối lại
        // không có phiên rồi nhận lỗi "Authentication failed" (QA A-15).
        if (useAuthStore.getState().isAuthenticated && reconnectAttemptsRef.current < maxReconnectAttempts) {
          const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
          reconnectAttemptsRef.current += 1;

          reconnectTimeoutRef.current = setTimeout(() => {
            console.log(`[WS] Reconnecting... (attempt ${reconnectAttemptsRef.current})`);
            connect();
          }, delay);
        }
      };

      ws.onerror = () => {
        // Silent error - WebSocket might not be available
        console.log("[WS] Connection error - will retry");
      };

      wsRef.current = ws;
    } catch (error) {
      console.error("[WS] Failed to create connection:", error);
    }
  }, [isAuthenticated, handleNotification, queryClient]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (wsRef.current) {
      // Gỡ handler trước khi đóng: `close()` kích hoạt `onclose` bất đồng bộ, và handler đó lên lịch nối lại.
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      wsRef.current.close(1000, "User disconnected");
      wsRef.current = null;
    }

    reconnectAttemptsRef.current = 0;
  }, []);

  // Send ping every 30s to keep connection alive
  useEffect(() => {
    if (!wsRef.current) return;

    const pingInterval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ event: "ping" }));
      }
    }, 30000);

    return () => clearInterval(pingInterval);
  }, []);

  // Connect when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [isAuthenticated, connect, disconnect]);

  return {
    isConnected: wsRef.current?.readyState === WebSocket.OPEN,
    connect,
    disconnect,
  };
}
