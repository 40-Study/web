"use client";

import { useState } from "react";
import { Bell, BellOff, MoreVertical, Pin, PinOff, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConversation } from "@/hooks/queries/use-conversations";
import { useMuteConversation, usePinConversation } from "@/hooks/queries/use-conversation-actions";

/**
 * Thanh công cụ của khung chat: biểu tượng trạng thái (đã ghim / đã tắt thông báo) và menu "..." gồm ghim cuộc
 * trò chuyện, tắt/bật thông báo, tìm tin nhắn. Cờ `is_pinned`/`is_muted` nằm ở chi tiết hội thoại; chat nhóm không
 * tự hỏi chi tiết lúc mở nên chỉ nạp khi mở menu lần đầu (DM đã có sẵn trong cache).
 */
export function ConversationChatMenu({
  conversationId,
  isDirect,
  onSearch,
}: {
  conversationId: string;
  isDirect: boolean;
  onSearch: () => void;
}) {
  const [opened, setOpened] = useState(false);
  const { data: conversation } = useConversation(conversationId, { enabled: isDirect || opened });
  const pinConversation = usePinConversation(conversationId);
  const muteConversation = useMuteConversation(conversationId);
  const pinned = conversation?.is_pinned === true;
  const muted = conversation?.is_muted === true;

  return (
    <div className="flex items-center justify-end gap-1 border-b px-2 py-1" data-testid="conversation-chat-toolbar">
      {pinned && <Pin className="h-3.5 w-3.5 text-muted-foreground" role="img" aria-label="Đã ghim" />}
      {muted && <BellOff className="h-3.5 w-3.5 text-muted-foreground" role="img" aria-label="Đã tắt thông báo" />}
      <DropdownMenu onOpenChange={(open) => open && setOpened(true)}>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Tuỳ chọn cuộc trò chuyện">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {/* Chưa nạp xong chi tiết (chat nhóm nạp khi mở menu): chưa biết đang ghim/tắt hay không nên khoá hai mục, tránh gửi nhầm chiều. */}
          <DropdownMenuItem
            onSelect={() => pinConversation.mutate(!pinned)}
            disabled={!conversation || pinConversation.isPending}
          >
            {pinned ? <PinOff /> : <Pin />} {pinned ? "Bỏ ghim cuộc trò chuyện" : "Ghim cuộc trò chuyện"}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => muteConversation.mutate(!muted)}
            disabled={!conversation || muteConversation.isPending}
          >
            {muted ? <Bell /> : <BellOff />} {muted ? "Bật thông báo" : "Tắt thông báo"}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onSearch}>
            <Search /> Tìm tin nhắn
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
