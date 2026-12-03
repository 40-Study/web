"use client";

import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { useAiHealth } from "@/hooks/queries/use-ai";
import { AI_UNAVAILABLE_MESSAGE } from "@/services/ai.service";

/**
 * Trạng thái service AI từ `GET /api/ai/health`. AI tắt (healthy:false) hoặc không gọi được health thì hiện
 * banner kèm nút thử lại — contract C2: KHÔNG ẩn mục AI.
 */
export function AiStatusBanner() {
  const health = useAiHealth();

  if (health.isLoading) {
    return (
      <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        Đang kiểm tra…
      </span>
    );
  }

  if (health.data?.healthy) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        Đang hoạt động
      </span>
    );
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900"
    >
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
      <span className="flex-1">
        {AI_UNAVAILABLE_MESSAGE}. Bạn vẫn có thể gửi câu hỏi, hoặc thử lại sau ít phút.
      </span>
      <button
        type="button"
        disabled={health.isFetching}
        onClick={() => void health.refetch()}
        className="inline-flex h-7 items-center gap-1 rounded-lg border border-amber-200 bg-card px-2.5 text-xs font-medium text-amber-900 shadow-xs transition-colors hover:bg-amber-50 disabled:opacity-50"
      >
        <RefreshCw className={health.isFetching ? "h-3 w-3 animate-spin" : "h-3 w-3"} aria-hidden="true" />
        Thử lại
      </button>
    </div>
  );
}
