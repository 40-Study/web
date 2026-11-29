/** G28: chế độ tập trung — phím T bật/tắt, Esc thoát, nhớ qua localStorage, bỏ qua khi đang gõ. */

import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { FOCUS_MODE_STORAGE_KEY, useFocusMode } from "./use-focus-mode";

const press = (code: string, target: EventTarget = window, init: KeyboardEventInit = {}) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, ...init }));
  });

describe("useFocusMode", () => {
  beforeEach(() => window.localStorage.clear());

  it("T bật rồi tắt, lưu lựa chọn", () => {
    const { result } = renderHook(() => useFocusMode());
    expect(result.current.focusMode).toBe(false);
    press("KeyT");
    expect(result.current.focusMode).toBe(true);
    expect(window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY)).toBe("1");
    press("KeyT");
    expect(result.current.focusMode).toBe(false);
    expect(window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY)).toBe("0");
  });

  it("giữ phím T (keydown repeat) chỉ bật một lần", () => {
    const { result } = renderHook(() => useFocusMode());
    press("KeyT");
    press("KeyT", window, { repeat: true });
    press("KeyT", window, { repeat: true });
    press("KeyT", window, { repeat: true });
    expect(result.current.focusMode).toBe(true);
  });

  it("nhớ lựa chọn từ lần trước khi mount lại", () => {
    window.localStorage.setItem(FOCUS_MODE_STORAGE_KEY, "1");
    const { result } = renderHook(() => useFocusMode());
    expect(result.current.focusMode).toBe(true);
  });

  it("Esc thoát chế độ tập trung", () => {
    const { result } = renderHook(() => useFocusMode());
    act(() => result.current.setFocusMode(true));
    press("Escape");
    expect(result.current.focusMode).toBe(false);
    expect(window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY)).toBe("0");
  });

  it("gõ T trong ô nhập liệu hoặc kèm Ctrl không bật", () => {
    const { result } = renderHook(() => useFocusMode());
    const input = document.createElement("input");
    document.body.appendChild(input);
    press("KeyT", input);
    press("KeyT", window, { ctrlKey: true });
    expect(result.current.focusMode).toBe(false);
    input.remove();
  });
});
