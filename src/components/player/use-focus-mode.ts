"use client";

/**
 * Chế độ tập trung trong bài học (G28): ẩn header + mục lục bài để chỉ còn nội dung.
 *
 * - Nhớ lựa chọn qua localStorage (mọi bài, mọi khoá) — bật một lần thì bài sau vẫn tập trung.
 * - Phím `T` bật/tắt, `Esc` thoát (khi con trỏ không ở ô nhập liệu, không kèm Ctrl/⌘/Alt).
 * localStorage có thể bị chặn (chế độ riêng tư) → vẫn chạy được trong phiên, chỉ không nhớ.
 */

import { useCallback, useEffect, useState } from "react";

export const FOCUS_MODE_STORAGE_KEY = "fortex:lesson-focus-mode";
export const FOCUS_MODE_SHORTCUT_CODE = "KeyT";
/** Dòng thêm vào bảng phím tắt của player. */
export const FOCUS_MODE_SHORTCUT_ROW = { keys: ["T"], description: "Bật / tắt chế độ tập trung" };

function readStored(): boolean {
  try {
    return window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStored(value: boolean) {
  try {
    window.localStorage.setItem(FOCUS_MODE_STORAGE_KEY, value ? "1" : "0");
  } catch {
    /* bị chặn: chỉ không nhớ được, không ảnh hưởng chức năng */
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}

export function useFocusMode(): { focusMode: boolean; setFocusMode: (value: boolean) => void; toggleFocusMode: () => void } {
  // Đọc localStorage sau mount (không trong initializer) để HTML server và client khớp nhau.
  const [focusMode, setFocusModeState] = useState(false);
  useEffect(() => setFocusModeState(readStored()), []);

  const setFocusMode = useCallback((value: boolean) => {
    setFocusModeState(value);
    writeStored(value);
  }, []);

  const toggleFocusMode = useCallback(() => {
    setFocusModeState((prev) => {
      writeStored(!prev);
      return !prev;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // `repeat`: giữ phím T thì trình duyệt bắn keydown liên tục — chỉ tính lần nhấn đầu.
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.code === FOCUS_MODE_SHORTCUT_CODE) {
        e.preventDefault();
        toggleFocusMode();
      } else if (e.code === "Escape") {
        setFocusModeState((prev) => {
          if (prev) writeStored(false);
          return false;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleFocusMode]);

  return { focusMode, setFocusMode, toggleFocusMode };
}
