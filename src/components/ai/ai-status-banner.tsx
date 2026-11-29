"use client";

import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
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
      <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Đang kiểm tra trợ lý AI…
      </p>
    );
  }

  if (health.data?.healthy) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-xs text-green-700 dark:text-green-400">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Trợ lý AI đang hoạt động
      </p>
    );
  }

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">
        {AI_UNAVAILABLE_MESSAGE}. Bạn vẫn có thể gửi câu hỏi, hoặc thử lại sau ít phút.
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={health.isFetching}
        onClick={() => void health.refetch()}
      >
        <RefreshCw className={health.isFetching ? "mr-1 h-3.5 w-3.5 animate-spin" : "mr-1 h-3.5 w-3.5"} />
        Thử lại
      </Button>
    </div>
  );
}
