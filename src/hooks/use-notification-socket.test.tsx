/**
 * useNotificationSocket: đăng xuất phải ĐÓNG HẲN socket, không để nó tự nối lại không có phiên
 * (QA A-15: console báo "WebSocket … Authentication failed" sau khi đăng xuất).
 *
 * FakeWebSocket.close giống trình duyệt thật: gọi `onclose` BẤT ĐỒNG BỘ sau khi đóng. Đó chính là
 * chỗ lỗi cũ nằm: handler onclose (closure sinh lúc còn đăng nhập) lên lịch nối lại sau cả disconnect().
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { createTestQueryClient, createWrapper } from "@/test-utils/query-wrapper";
import { classScheduleKeys } from "./queries/use-class-schedule";
import { conversationKeys } from "./queries/use-conversations";
import { liveSessionKeys } from "./queries/use-live-sessions";
import { useNotificationSocket } from "./use-notification-socket";

class FakeWebSocket {
  static OPEN = 1;
  static instances: FakeWebSocket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: ((ev: { code: number; reason: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }
  send() {}
  close() {
    this.readyState = 3;
    setTimeout(() => this.onclose?.({ code: 1000, reason: "" }), 0);
  }
  open() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }
}

describe("useNotificationSocket — đăng xuất", () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "ws://test.local/api/ws");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.useFakeTimers();
    useAuthStore.getState().setSessionStatus("authenticated");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    useAuthStore.getState().reset();
  });

  it("đăng xuất rồi chờ hết thời gian nối lại: KHÔNG mở thêm kết nối nào", () => {
    renderHook(() => useNotificationSocket(), { wrapper: createWrapper() });
    expect(FakeWebSocket.instances).toHaveLength(1);
    act(() => FakeWebSocket.instances[0].open());

    act(() => useAuthStore.getState().setSessionStatus("anonymous"));
    // onclose bất đồng bộ + toàn bộ backoff nối lại (1s…30s) đều phải trôi qua mà không có kết nối mới.
    act(() => {
      vi.advanceTimersByTime(120_000);
    });

    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it("còn đăng nhập mà rớt kết nối thì vẫn tự nối lại", () => {
    renderHook(() => useNotificationSocket(), { wrapper: createWrapper() });
    act(() => FakeWebSocket.instances[0].open());

    act(() => FakeWebSocket.instances[0].onclose?.({ code: 1006, reason: "rớt mạng" }));
    act(() => {
      vi.advanceTimersByTime(1_500);
    });

    expect(FakeWebSocket.instances.length).toBeGreaterThan(1);
  });
});

describe("useNotificationSocket — thông báo phòng live", () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeWebSocket);
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "ws://test.local/api/ws");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    useAuthStore.getState().setSessionStatus("authenticated");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    useAuthStore.getState().reset();
  });

  it("thông báo reference_type=livestream làm mới danh sách buổi live và thời khoá biểu (hiện 'Vào phòng'); loại khác thì không", () => {
    const client = createTestQueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useNotificationSocket(), { wrapper: createWrapper(client) });
    act(() => FakeWebSocket.instances[0].open());
    const send = (payload: Record<string, unknown>) =>
      act(() => FakeWebSocket.instances[0].onmessage?.({ data: JSON.stringify({ event: "notification", payload }) }));

    send({ title: "Giỏ hàng", content: "x", notification_type: "payment_success", reference_type: "order", reference_id: "o1" });
    const keys = () => spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
    expect(keys()).not.toContain(JSON.stringify(liveSessionKeys.all));
    expect(keys()).not.toContain(JSON.stringify(classScheduleKeys.all));

    send({ title: "Phòng học đã mở", content: "x", notification_type: "room_opened", reference_type: "livestream", reference_id: "room-1" });
    expect(keys()).toContain(JSON.stringify(liveSessionKeys.all));
    expect(keys()).toContain(JSON.stringify(classScheduleKeys.all));
  });

  // Bug: giáo viên kết thúc buổi mà trang lịch của học sinh còn nút "Vào phòng" (staleTime 30 giây, không tự tải lại).
  it("sự kiện live_session_ended làm mới danh sách buổi live và thời khoá biểu ngay", () => {
    const client = createTestQueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    renderHook(() => useNotificationSocket(), { wrapper: createWrapper(client) });
    act(() => FakeWebSocket.instances[0].open());
    act(() =>
      FakeWebSocket.instances[0].onmessage?.({
        data: JSON.stringify({ event: "live_session_ended", payload: { session_id: "s1", class_id: "c1" } }),
      })
    );
    const keys = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
    expect(keys).toContain(JSON.stringify(liveSessionKeys.all));
    expect(keys).toContain(JSON.stringify(classScheduleKeys.all));
  });

  // Sự kiện chat/presence tới cùng socket người dùng: không còn log "Unknown event"; tin mới làm mới danh sách hội thoại và
  // số tin chưa đọc (badge "Tin nhắn" của menu), trạng thái trực tuyến thì bỏ qua im lặng.
  it("conversation_new_message / user_online / user_offline / conversation_created: không log Unknown; tin mới làm mới hội thoại và số chưa đọc", () => {
    const client = createTestQueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    const log = vi.mocked(console.log);
    renderHook(() => useNotificationSocket(), { wrapper: createWrapper(client) });
    act(() => FakeWebSocket.instances[0].open());
    const emit = (event: string) =>
      act(() => FakeWebSocket.instances[0].onmessage?.({ data: JSON.stringify({ event, payload: { user_id: "u1", conversation_id: "c1" } }) }));
    const keys = () => spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));

    emit("user_online");
    emit("user_offline");
    expect(keys()).not.toContain(JSON.stringify(conversationKeys.unread()));

    emit("conversation_new_message");
    expect(keys()).toContain(JSON.stringify(conversationKeys.list()));
    expect(keys()).toContain(JSON.stringify(conversationKeys.unread()));

    spy.mockClear();
    emit("conversation_created");
    expect(keys()).toContain(JSON.stringify(conversationKeys.list()));

    const unknown = log.mock.calls.filter((c) => c[0] === "[WS] Unknown event:");
    expect(unknown).toEqual([]);
  });
});
