import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useChatUnread } from "./use-chat-unread";

describe("useChatUnread", () => {
  it("đếm tin tới khi chat đóng và xoá khi mở chat", () => {
    const { result, rerender } = renderHook(({ open }) => useChatUnread(open), { initialProps: { open: false } });
    act(() => result.current.noteIncoming());
    act(() => result.current.noteIncoming());
    expect(result.current.unread).toBe(2);
    rerender({ open: true });
    expect(result.current.unread).toBe(0);
  });

  it("không đếm khi chat đang mở", () => {
    const { result } = renderHook(() => useChatUnread(true));
    act(() => result.current.noteIncoming());
    expect(result.current.unread).toBe(0);
  });

  it("đóng chat rồi tin mới lại được đếm từ 0", () => {
    const { result, rerender } = renderHook(({ open }) => useChatUnread(open), { initialProps: { open: true } });
    rerender({ open: false });
    act(() => result.current.noteIncoming());
    expect(result.current.unread).toBe(1);
  });
});
