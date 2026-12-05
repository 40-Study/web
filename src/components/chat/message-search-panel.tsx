"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchMessages } from "@/hooks/queries/use-conversation-actions";
import { senderDisplayName } from "./message-bubble";

const DEBOUNCE_MS = 300;

/** Ô tìm tin trong một hội thoại, liệt kê kết quả; bấm một kết quả thì `onSelect` (cuộn tới tin nếu đã nạp). */
export function MessageSearchPanel({
  conversationId,
  onSelect,
  onClose,
}: {
  conversationId: string;
  onSelect: (messageId: string) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState("");
  const [keyword, setKeyword] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(input.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  const { data, isFetching, isError } = useSearchMessages(conversationId, keyword);
  const results = keyword ? (data?.messages ?? []) : [];

  return (
    <div className="border-b bg-muted/30 p-3" data-testid="message-search-panel">
      <div className="flex items-center gap-2">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
          placeholder="Tìm tin nhắn trong cuộc trò chuyện..."
          aria-label="Tìm tin nhắn"
          className="h-9 flex-1"
        />
        {isFetching && <Loader2 className="h-4 w-4 animate-spin" aria-label="Đang tìm" />}
        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={onClose} aria-label="Đóng tìm kiếm">
          <X className="h-4 w-4" />
        </Button>
      </div>
      {keyword && (
        <ul className="mt-2 max-h-52 space-y-0.5 overflow-y-auto" aria-label="Kết quả tìm tin nhắn">
          {isError ? (
            <li className="px-2 py-2 text-sm text-muted-foreground">Không tìm được tin nhắn. Hãy thử lại.</li>
          ) : results.length === 0 && !isFetching ? (
            <li className="px-2 py-2 text-sm text-muted-foreground">Không tìm thấy tin nhắn nào.</li>
          ) : (
            results.map((m) => (
              <li key={m.id}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onSelect(m.id)}
                  className="h-auto w-full flex-col items-start gap-0.5 whitespace-normal px-2 py-1.5 text-left text-sm font-normal"
                >
                  <span className="text-xs text-muted-foreground">
                    {senderDisplayName(m)} ·{" "}
                    {new Date(m.created_at).toLocaleString("vi-VN", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="line-clamp-2 break-words">{m.content}</span>
                </Button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
