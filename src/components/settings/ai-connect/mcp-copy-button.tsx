"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Nút sao chép một chuỗi (token, URL, đoạn cấu hình); báo "Đã chép" trong chốc lát hoặc lỗi nếu trình duyệt chặn. */
export function McpCopyButton({ value, label = "Sao chép" }: { value: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("error");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1800);
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={copy} className="shrink-0 gap-1.5 rounded-lg" aria-live="polite">
      {state === "copied" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      {state === "copied" ? "Đã chép" : state === "error" ? "Không chép được" : label}
    </Button>
  );
}

/** Ô hiển thị một chuỗi dài kèm nút sao chép. */
export function McpCopyField({ value, label, mono = true }: { value: string; label?: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-2">
      <code className={`min-w-0 flex-1 break-all px-1 text-sm text-foreground ${mono ? "font-mono" : ""}`}>{value}</code>
      <McpCopyButton value={value} label={label} />
    </div>
  );
}
