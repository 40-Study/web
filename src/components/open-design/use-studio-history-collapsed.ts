"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "studio-history-collapsed";
/** Từ độ rộng này trở lên, lần đầu (chưa có lựa chọn đã nhớ) lịch sử mở sẵn; hẹp hơn thì thu gọn để chừa chỗ cho chat. */
export const HISTORY_OPEN_MIN_WIDTH = 1440;

function readStored(): boolean | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === null ? null : raw === "1";
  } catch {
    return null;
  }
}

/**
 * Thu gọn / mở rộng panel lịch sử hội thoại của AI Studio (desktop). Lựa chọn của người dùng được nhớ ở localStorage
 * (try/catch); chưa có thì mặc định theo độ rộng cửa sổ. Lần render đầu thu gọn (khớp HTML từ máy chủ), và chuyển động
 * chỉ bật sau khi đã áp dụng giá trị đã nhớ để tải lại trang không thấy panel trượt.
 */
export function useStudioHistoryCollapsed(): { collapsed: boolean; toggle: () => void; animate: boolean } {
  const [collapsed, setCollapsed] = useState(true);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    setCollapsed(readStored() ?? window.innerWidth < HISTORY_OPEN_MIN_WIDTH);
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setAnimate(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, []);
  const toggle = useCallback(() => {
    const next = !collapsed;
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Không ghi nhớ được thì giữ trạng thái trong phiên hiện tại.
    }
    setCollapsed(next);
  }, [collapsed]);
  return { collapsed, toggle, animate };
}
