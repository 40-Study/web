"use client";

import { Loader2, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BASE_TEACHER_CONTACTS_PARAMS,
  useTeacherMessagingContacts,
} from "@/hooks/queries/use-teacher-messaging-contacts";
import { useStartDirectChat } from "@/hooks/use-start-direct-chat";
import { BLOCKED_TOOLTIP, TEACHER_FORBIDDEN_MESSAGE } from "@/lib/teacher-messaging-copy";

/**
 * Danh bạ giáo viên đã tải đủ thì mới kết luận "người này không nhắn được". Danh bạ bị cắt ở `limit`
 * (`total` lớn hơn số dòng) hoặc chưa tải/lỗi thì chưa biết: vẫn hiện nút, backend là nơi quyết định.
 */
function useReachability(userId: string): "unknown" | "unreachable" | "blocked" | "ok" {
  const { data } = useTeacherMessagingContacts(BASE_TEACHER_CONTACTS_PARAMS);
  if (!data || data.total > data.contacts.length) return "unknown";
  const contact = data.contacts.find((c) => c.user_id === userId);
  if (!contact) return "unreachable";
  return contact.is_blocked ? "blocked" : "ok";
}

/**
 * Nút "Nhắn tin" tới một người: tạo (hoặc mở lại) hội thoại DM rồi chuyển sang `/messages?conversation=<id>`.
 * `icon` (32px, trong bảng/danh sách) · `button` (outline có chữ, ở đầu hồ sơ).
 * Người không có trong danh bạ nhắn tin của giáo viên (vd. chỉ học lớp cá nhân không gắn khoá) thì không vẽ nút;
 * người đã chặn thì nút bị vô hiệu kèm tooltip.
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
  const reach = useReachability(userId);
  if (reach === "unreachable") return null;

  const blocked = reach === "blocked";
  const ariaLabel = `Nhắn tin cho ${name}`;
  const Icon = chat.isPending ? Loader2 : MessageSquare;
  const iconClass = chat.isPending ? "h-4 w-4 animate-spin" : "h-4 w-4";
  const disabled = blocked || chat.isBusy;
  const title = blocked ? BLOCKED_TOOLTIP : variant === "icon" ? ariaLabel : undefined;

  if (variant === "icon") {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0"
        title={title}
        aria-label={ariaLabel}
        disabled={disabled}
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
      title={title}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => chat.start(userId)}
    >
      <Icon className={`mr-1.5 ${iconClass}`} aria-hidden="true" />
      {label}
    </Button>
  );
}
