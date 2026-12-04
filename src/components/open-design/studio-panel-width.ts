"use client";

import { useCallback, useState } from "react";

export const PANEL_MIN = 380;
export const PANEL_MAX = 920;
export const PANEL_DEFAULT = 560;
/** Bề rộng tối thiểu còn lại cho cột hội thoại khi kéo rộng panel. */
export const CHAT_MIN = 360;
/** Khoảng cách giữa cột hội thoại và panel (ml-3 của panel), nằm ngoài CHAT_MIN. */
export const PANEL_GAP = 12;

const storageKey = (userID?: string) => `fortex.studio.result-panel-width.${userID ?? "anonymous"}`;

export function clampPanelWidth(width: number, containerWidth?: number): number {
  const max = containerWidth ? Math.max(PANEL_MIN, Math.min(PANEL_MAX, containerWidth - CHAT_MIN - PANEL_GAP)) : PANEL_MAX;
  return Math.round(Math.min(max, Math.max(PANEL_MIN, width)));
}

export function readPanelWidth(userID?: string): number {
  try {
    const raw = Number(window.localStorage.getItem(storageKey(userID)));
    return Number.isFinite(raw) && raw > 0 ? clampPanelWidth(raw) : PANEL_DEFAULT;
  } catch {
    return PANEL_DEFAULT;
  }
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
  const commit = useCallback((value: number) => writePanelWidth(userID, value), [userID]);
  return { width, setWidth, commit };
}
