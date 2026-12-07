"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Đếm tin chat chưa đọc khi ngăn chat đang đóng. ChatTab chỉ mount lúc mở nên tin tới lúc đóng không có ai nhận:
 * RoomClient gọi `noteIncoming` cho mỗi tin của người khác, số đếm hiện trên nút Chat và về 0 khi ngăn chat mở.
 */
export function useChatUnread(chatOpen: boolean) {
  const [unread, setUnread] = useState(0);
  const openRef = useRef(chatOpen);
  openRef.current = chatOpen;

  useEffect(() => {
    if (chatOpen) setUnread(0);
  }, [chatOpen]);

  const noteIncoming = useCallback(() => {
    if (!openRef.current) setUnread((n) => n + 1);
  }, []);

  return { unread, noteIncoming };
}
