"use client";

import { Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStartDirectChat } from "@/hooks/use-start-direct-chat";

const TEACHER_FORBIDDEN_MESSAGE = "Không thể nhắn: người này không còn trong lớp hoặc khoá bạn dạy.";

/**
 * Nút "Nhắn tin" tới một người: tạo (hoặc mở lại) hội thoại DM rồi chuyển sang `/messages?conversation=<id>`.
 * `icon` (32px, trong bảng/danh sách) · `button` (outline có chữ, ở đầu hồ sơ).
 */
export function MessageUserButton({
  userId,
  name,
  variant = "icon",
  forbiddenMessage = TEACHER_FORBIDDEN_MESSAGE,
  label = "Nhắn tin",
}: {
  userId: string;
  name: string;
  variant?: "icon" | "button";
  forbiddenMessage?: string;
  /** Chữ trên nút variant="button" (vd. "Nhắn phụ huynh"). */
  label?: string;
}) {
  const chat = useStartDirectChat({ forbiddenMessage });
  const ariaLabel = `Nhắn tin cho ${name}`;
  const Icon = chat.isPending ? Loader2 : MessageSquare;
  const iconClass = chat.isPending ? "h-4 w-4 animate-spin" : "h-4 w-4";

  if (variant === "icon") {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0"
        title={ariaLabel}
        aria-label={ariaLabel}
        disabled={chat.isPending}
        onClick={() => chat.start(userId)}
      >
        <Icon className={iconClass} aria-hidden="true" />
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={ariaLabel}
      disabled={chat.isPending}
      onClick={() => chat.start(userId)}
    >
      <Icon className={`mr-1.5 ${iconClass}`} aria-hidden="true" />
      {label}
    </Button>
  );
}
