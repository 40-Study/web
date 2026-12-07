import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { Message } from "@/services/conversation.service";
import type { MessageListData } from "./message-cache";
import { useBufferedRealtimeMessages } from "./use-buffered-realtime-messages";

const KEY = ["conversations", "messages", "c1", 1] as const;

const msg = (id: string): Message => ({ id, conversation_id: "c1", content: id }) as unknown as Message;

function setup() {
  const qc = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const hook = renderHook(() => useBufferedRealtimeMessages(KEY), { wrapper });
  const ids = () => (qc.getQueryData<MessageListData>(KEY)?.messages ?? []).map((m) => m.id);
  return { qc, hook, ids };
}

describe("useBufferedRealtimeMessages", () => {
  it("tin về khi lịch sử còn đang tải: giữ lại, rồi gộp vào lịch sử đã về (bản chụp trước tin đó)", () => {
    const { qc, hook, ids } = setup();
    act(() => hook.result.current.apply(msg("m3")));
    expect(hook.result.current.hasPending).toBe(true);
    expect(ids()).toEqual([]);

    // Lịch sử về nhưng không có m3 (chụp trước khi m3 được ghi).
    act(() => {
      qc.setQueryData<MessageListData>(KEY, { messages: [msg("m2"), msg("m1")], total_count: 2 });
    });
    act(() => hook.result.current.flush());

    expect(ids()).toEqual(["m3", "m2", "m1"]);
    expect(qc.getQueryData<MessageListData>(KEY)?.total_count).toBe(3);
    expect(hook.result.current.hasPending).toBe(false);
  });

  it("lịch sử đã có tin đó thì không nhân đôi; nhiều tin giữ đúng thứ tự mới nhất trước", () => {
    const { qc, hook, ids } = setup();
    act(() => {
      hook.result.current.apply(msg("m3"));
      hook.result.current.apply(msg("m4"));
    });
    act(() => {
      qc.setQueryData<MessageListData>(KEY, { messages: [msg("m3"), msg("m2")], total_count: 2 });
    });
    act(() => hook.result.current.flush());
    expect(ids()).toEqual(["m4", "m3", "m2"]);
    expect(qc.getQueryData<MessageListData>(KEY)?.total_count).toBe(3);
  });

  it("đã có lịch sử trong cache: chèn ngay, không giữ lại", () => {
    const { qc, hook, ids } = setup();
    qc.setQueryData<MessageListData>(KEY, { messages: [msg("m1")], total_count: 1 });
    act(() => hook.result.current.apply(msg("m2")));
    expect(ids()).toEqual(["m2", "m1"]);
    expect(hook.result.current.hasPending).toBe(false);
  });

  it("flush khi không có gì giữ lại: không đụng tới cache", () => {
    const { qc, hook } = setup();
    const data: MessageListData = { messages: [msg("m1")], total_count: 1 };
    qc.setQueryData(KEY, data);
    act(() => hook.result.current.flush());
    expect(qc.getQueryData(KEY)).toBe(data);
  });
});
