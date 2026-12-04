"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

const ACTION_BUTTON = "h-7 w-7 rounded-md text-muted-foreground hover:text-foreground";

/**
 * Hàng thao tác lặng dưới câu trả lời AI: sao chép và (nếu nơi dùng hỗ trợ) tạo lại. Không có nút thích / không thích
 * vì chưa có endpoint ghi nhận phản hồi.
 */
export function AiMessageActions({
  content,
  copyLabel = "Sao chép",
  onRetry,
  canRetry = true,
}: {
  content: string;
  copyLabel?: string;
  /** Không truyền thì không hiện nút tạo lại. */
  onRetry?: () => void;
  canRetry?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setCopyError(false);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError(true);
    }
  };

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void handleCopy()}
        aria-label={copied ? "Đã sao chép" : copyLabel}
        title={copied ? "Đã sao chép" : copyLabel}
        className={cn(ACTION_BUTTON, copied && "text-emerald-600 hover:text-emerald-600")}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
      {onRetry && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={!canRetry}
          onClick={onRetry}
          aria-label="Tạo lại câu trả lời"
          title="Tạo lại câu trả lời"
          className={ACTION_BUTTON}
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      )}
      {copyError && (
        <span role="status" className="ml-1 text-xs text-muted-foreground">
          Chưa sao chép được. Bạn có thể chọn văn bản để sao chép.
        </span>
      )}
    </div>
  );
}
