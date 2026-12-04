"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AiAssistantLauncher } from "@/components/ai/global/ai-assistant-launcher";
import { queryClient } from "@/lib/query-client";
import { AuthBootstrap } from "./auth-bootstrap";
import { TOAST_STYLE } from "./toast-colors";

interface ProvidersProps {
  children: React.ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthBootstrap />
      {/* Radix Tooltip bắt buộc có Provider ở gốc: một lần cho cả app. */}
      <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
      {/* Trợ lý AI có trên mọi màn hình: tự ẩn khi chưa đăng nhập hoặc ở màn hình không phù hợp. */}
      <AiAssistantLauncher />
      <Toaster position="top-right" richColors closeButton style={TOAST_STYLE} />
    </QueryClientProvider>
  );
}
