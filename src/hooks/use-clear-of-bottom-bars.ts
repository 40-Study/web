"use client";

import { useEffect, useState, type RefObject } from "react";

/** Thanh nằm ngang ở đáy phòng học: hàng nút thao tác và (trên điện thoại) hàng công cụ. */
const BOTTOM_BAR_SELECTOR = ".rl-actions, .rl-rail";

/**
 * Khoảng (px) cần chừa từ đáy vùng chứa để một lớp phủ nổi không đè lên các thanh nút ở đáy.
 * Chỉ tính phần tử trải hơn nửa bề ngang vùng chứa, nên cột công cụ dọc bên phải màn hình rộng không bị tính.
 * Đo lại khi cửa sổ đổi cỡ hoặc cây DOM thay đổi (LiveKit dựng thanh nút sau khi kết nối).
 */
export function measureBottomBarsClearance(container: HTMLElement): number {
  const area = container.getBoundingClientRect();
  let top = area.bottom;
  container.querySelectorAll<HTMLElement>(BOTTOM_BAR_SELECTOR).forEach((bar) => {
    const rect = bar.getBoundingClientRect();
    if (rect.width < area.width / 2 || rect.height === 0) return;
    top = Math.min(top, rect.top);
  });
  return Math.max(0, Math.round(area.bottom - top));
}

export function useClearOfBottomBars(anchorRef: RefObject<HTMLElement | null>): number {
  const [clearance, setClearance] = useState(0);

  useEffect(() => {
    const container = anchorRef.current?.parentElement;
    if (!container) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      setClearance(measureBottomBarsClearance(container));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    const mutations = new MutationObserver(schedule);
    mutations.observe(container, { childList: true, subtree: true });
    window.addEventListener("resize", schedule);
    return () => {
      mutations.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [anchorRef]);

  return clearance;
}
