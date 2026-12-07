"use client";

import { useUnreadCount } from "@/hooks/queries/use-conversations";

// Cùng kiểu số đỏ với badge "Bài tập" (student-nav-badges.tsx / teacher-nav-badges.tsx): góc icon khi menu thu gọn, cuối dòng khi mở.
const CORNER_BADGE_CLASS =
  "absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-none text-white";
const INLINE_BADGE_CLASS =
  "ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none text-white tabular-nums";

/**
 * Tổng tin nhắn chưa đọc (GET /messages/unread) cho mục "Tin nhắn" của menu, mọi vai có mục này dùng chung một nguồn.
 * Tin mới tới qua WebSocket làm mới truy vấn này ngay (use-notification-socket); không có tin chưa đọc thì không hiện gì.
 */
export function MessagesNavBadge({ inline = false }: { inline?: boolean }) {
  const { data } = useUnreadCount();
  const count = data?.total_unread ?? 0;
  if (count <= 0) return null;
  const text = count > 99 ? "99+" : String(count);
  return (
    <>
      <span className="sr-only">{`, ${count} tin nhắn chưa đọc`}</span>
      <span aria-hidden="true" data-testid="messages-unread-badge" className={inline ? INLINE_BADGE_CLASS : CORNER_BADGE_CLASS}>
        {text}
      </span>
    </>
  );
}
