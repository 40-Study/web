"use client";

import { useEffect } from "react";
import { create } from "zustand";

/**
 * Tạm ẩn trợ lý AI khi người học đang làm bài có chấm điểm (bài kiểm tra trong trình phát bài học, bài tập/trắc
 * nghiệm trong phòng học trực tuyến). Route không đủ để biết việc này vì bài làm mở ngay trên trang bài học / phòng
 * học, nên màn hình làm bài tự báo bằng `useSuppressAiAssistant(đangLàmBài)`. Đếm số nơi đang yêu cầu ẩn để hai lớp
 * phủ chồng nhau không mở lại trợ lý khi một lớp đóng.
 */
interface SuppressionState {
  count: number;
  acquire: () => void;
  release: () => void;
}

export const useAiAssistantSuppressionStore = create<SuppressionState>((set) => ({
  count: 0,
  acquire: () => set((s) => ({ count: s.count + 1 })),
  release: () => set((s) => ({ count: Math.max(0, s.count - 1) })),
}));

/** Gọi ở màn hình làm bài: `active` = đang có bài chấm điểm mở. Tự nhả khi `active` về false hoặc component bị gỡ. */
export function useSuppressAiAssistant(active: boolean): void {
  const acquire = useAiAssistantSuppressionStore((s) => s.acquire);
  const release = useAiAssistantSuppressionStore((s) => s.release);
  useEffect(() => {
    if (!active) return;
    acquire();
    return release;
  }, [active, acquire, release]);
}

export const useAiAssistantSuppressed = () => useAiAssistantSuppressionStore((s) => s.count > 0);
