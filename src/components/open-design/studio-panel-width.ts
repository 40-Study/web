"use client";

import { useCallback, useState } from "react";

export const PANEL_MIN = 380;
export const PANEL_MAX = 1400;
export const PANEL_DEFAULT = 560;
/** Bề rộng tối thiểu còn lại cho cột hội thoại khi kéo rộng panel. */
export const CHAT_MIN = 360;
/** Khoảng cách giữa cột hội thoại và panel, nằm ngoài CHAT_MIN. Panel liền sát hội thoại (chỉ có viền) nên bằng 0. */
export const PANEL_GAP = 0;

const storageKey = (userID?: string) => `fortex.studio.result-panel-width.${userID ?? "anonymous"}`;

export function clampPanelWidth(width: number, containerWidth?: number): number {
  const max = containerWidth ? Math.max(PANEL_MIN, Math.min(PANEL_MAX, containerWidth - CHAT_MIN - PANEL_GAP)) : PANEL_MAX;
  return Math.round(Math.min(max, Math.max(PANEL_MIN, width)));
}

function readStoredWidth(userID?: string): number | null {
  try {
    const raw = Number(window.localStorage.getItem(storageKey(userID)));
    return Number.isFinite(raw) && raw > 0 ? clampPanelWidth(raw) : null;
  } catch {
    return null;
  }
}

export function readPanelWidth(userID?: string): number {
  return readStoredWidth(userID) ?? PANEL_DEFAULT;
}

/** Phần chiều cao panel không dành cho slide: tiêu đề, dải thumbnail, ghi chú, chân trang và đệm. */
const PANEL_CHROME_HEIGHT = 340;
/** Panel không chiếm quá phần này của vùng làm việc khi tự chọn độ rộng. */
const AUTO_WIDTH_SHARE = 0.6;
/** Bề rộng cột hội thoại thoải mái (720px + lề) mà lựa chọn tự động phải chừa lại, kể cả khoảng cách với panel. */
const CHAT_COMFORT = 760 + PANEL_GAP;

/**
 * Độ rộng mặc định theo chiều cao có sẵn: slide 16:9 lớn dần cùng màn hình cao thay vì để trống phía dưới. Không bao giờ
 * nhỏ hơn PANEL_DEFAULT (màn hình thấp/hẹp giữ nguyên như cũ) và chừa CHAT_COMFORT cho hội thoại. Người dùng đã kéo thì
 * dùng giá trị đã nhớ, không gọi hàm này.
 */
export function autoPanelWidth(containerWidth: number, panelHeight: number): number {
  if (containerWidth <= 0 || panelHeight <= 0) return PANEL_DEFAULT;
  const fitHeight = ((panelHeight - PANEL_CHROME_HEIGHT) * 16) / 9 + 40;
  const cap = Math.min(PANEL_MAX, containerWidth * AUTO_WIDTH_SHARE, containerWidth - CHAT_COMFORT);
  return clampPanelWidth(Math.max(PANEL_DEFAULT, Math.min(fitHeight, cap)), containerWidth);
}

function writePanelWidth(userID: string | undefined, width: number) {
  try {
    window.localStorage.setItem(storageKey(userID), String(width));
  } catch {
    /* storage đầy hoặc bị chặn: chỉ mất việc nhớ độ rộng, không ảnh hưởng thao tác */
  }
}

/** Bề rộng panel kết quả: nhớ theo từng người dùng, đọc lười để không lệch khi render phía server. */
export function usePanelWidth(userID?: string) {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? PANEL_DEFAULT : readPanelWidth(userID)));
  const hasStored = () => readStoredWidth(userID) !== null;
  const commit = useCallback((value: number) => writePanelWidth(userID, value), [userID]);
  return { width, setWidth, commit, hasStored };
}
