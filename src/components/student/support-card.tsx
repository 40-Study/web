"use client";

import Link from "next/link";
import { Bot, HelpCircle, LifeBuoy } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SupportCardProps {
  variant?: "default" | "gradient";
}

/**
 * Thẻ "Cần hỗ trợ". Trước đây trỏ tới /ai-chat (route đã redirect về trang chủ — sản phẩm không
 * làm AI) và hứa "chat với AI hoặc mentor" dù không có kênh chat nào (F3/F4, QA vòng 2). Nay dẫn
 * tới trang Trợ giúp (/help) — nơi có câu hỏi thường gặp và email hỗ trợ thật.
 * G1 (29/11): AI giữ nguyên, /ai-chat là trang chat thật — thêm lối phụ "Hỏi trợ lý AI" cạnh trang trợ giúp.
 */
export function SupportCard({ variant = "gradient" }: SupportCardProps) {
  if (variant === "gradient") {
    return (
      <div className="bg-gradient-to-br from-primary-500 to-primary-600 rounded-2xl p-5 shadow-sm relative overflow-hidden">
        {/* Decorative */}
        <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-16 h-16 bg-white/10 rounded-full translate-y-1/2 -translate-x-1/2" />

        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <LifeBuoy className="w-4 h-4 text-white" />
            </div>
          </div>

          <p className="text-xs font-semibold text-white/80 uppercase tracking-wide mb-1">
            Cần hỗ trợ?
          </p>
          <p className="text-sm font-semibold text-white mb-4">
            Xem câu hỏi thường gặp hoặc liên hệ đội hỗ trợ
          </p>

          <Button
            asChild
            variant="outline"
            className="gap-2 rounded-xl border-transparent bg-card px-4 py-2 text-sm font-semibold text-primary-600 hover:bg-muted/50 dark:bg-card dark:text-primary-400"
          >
            <Link href="/help">
              <HelpCircle className="w-4 h-4" />
              Mở trang trợ giúp
            </Link>
          </Button>
          <Link
            href="/ai-chat"
            className="mt-3 flex items-center gap-1.5 text-sm font-medium text-white/90 underline-offset-4 hover:underline"
          >
            <Bot className="w-4 h-4" />
            Hỏi trợ lý AI
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl p-5 shadow-sm border border-border">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center dark:bg-primary-500/15">
          <HelpCircle className="w-4 h-4 text-primary-600 dark:text-primary-400" />
        </div>
        <span className="text-xs font-bold text-foreground uppercase tracking-wide">
          Hỗ trợ
        </span>
      </div>

      <p className="text-sm text-muted-foreground mb-4">
        Có thắc mắc? Xem câu hỏi thường gặp hoặc liên hệ đội hỗ trợ.
      </p>

      <Button asChild className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold">
        <Link href="/help">Mở trang trợ giúp</Link>
      </Button>
      <Link
        href="/ai-chat"
        className="mt-2 block w-full text-center px-4 py-2 text-sm font-medium text-primary-600 hover:underline dark:text-primary-400"
      >
        Hỏi trợ lý AI
      </Link>
    </div>
  );
}
