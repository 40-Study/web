"use client";

import { useSyncExternalStore } from "react";

const KEY = "class-pulse-sharing-opt-out";
const listeners = new Set<() => void>();

/** Chỉ dùng khi localStorage không ghi được (chế độ riêng tư): lựa chọn có hiệu lực trong phiên này. */
let memoryOverride: boolean | null = null;

/** Mặc định BẬT (giáo viên của lớp thấy nhịp lớp); học sinh tắt được bất cứ lúc nào và lựa chọn được nhớ trên trình duyệt. */
export function readPulseSharing(): boolean {
  if (memoryOverride !== null) return memoryOverride;
  try {
    return window.localStorage.getItem(KEY) !== "1";
  } catch {
    return true;
  }
}

export function writePulseSharing(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, "1");
    memoryOverride = null;
  } catch {
    memoryOverride = on;
  }
  listeners.forEach((listener) => listener());
}

const getSnapshot = readPulseSharing;

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePulseSharing(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, getSnapshot, () => true);
  return [on, writePulseSharing];
}
