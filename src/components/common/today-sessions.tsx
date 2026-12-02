"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import { format } from "date-fns";
import { CalendarCheck } from "lucide-react";
import { timeRangeLabel } from "@/lib/teacher-class-date-label";

/** Một dòng của khối "Hôm nay": buổi lớp hoặc buổi live (trang lịch giảng dạy dùng lại). */
export interface TodaySessionItem {
  id: string;
  start: Date;
  end: Date;
  title: string;
  /** Phòng, chủ đề... một dòng phụ; vắng thì ẩn. */
  detail?: string;
  /** Nút hành động bên phải (Điểm danh, Vào phòng live). */
  action?: ReactNode;
  /** Chữ ở cột giờ thay cho "19:00–21:00", cho mục chỉ có một mốc (vd. bài tập "Hạn 22:04"). Vắng = khoảng giờ. */
  timeLabel?: string;
}

const WEEKDAY_FULL = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];

export interface TodaySessionsProps {
  items: TodaySessionItem[];
  now: Date;
  /** Số dòng tối đa; phần còn lại gộp thành "+N buổi nữa". */
  limit?: number;
  /** Link cuối khối (vd. "Xem lịch giảng dạy"); vắng thì không hiện. */
  footerLink?: { href: string; label: string };
  /** Có thì "+ N buổi nữa" là link (vd. neo tới lịch bên dưới) thay vì chữ thường. */
  moreHref?: string;
  /** Danh từ đếm ở đầu khối và "+ N … nữa". Mặc định "buổi"; khối trộn buổi học và bài tập dùng "mục". */
  unit?: string;
}

/** Khối "Hôm nay, thứ Tư 02/12": các buổi dạy trong ngày, sắp theo giờ. Không có buổi nào thì không render. */
export function TodaySessions({ items, now, limit = 3, footerLink, moreHref, unit = "buổi" }: TodaySessionsProps) {
  // Id riêng mỗi khối: trang có thể có hai khối Hôm nay mà aria-labelledby không trỏ nhầm.
  const headingId = useId();
  if (items.length === 0) return null;
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;

  return (
    <section aria-labelledby={headingId} className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={headingId} className="flex items-center gap-2 font-semibold text-foreground">
          <CalendarCheck className="h-4 w-4 text-primary-600 dark:text-primary-400" aria-hidden="true" />
          Hôm nay, {WEEKDAY_FULL[now.getDay()]} {format(now, "dd/MM")}
        </h2>
        <span className="text-sm text-muted-foreground">{items.length} {unit}</span>
      </div>
      <ul className="divide-y">
        {shown.map((item) => {
          const past = item.end.getTime() <= now.getTime();
          return (
            <li key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              {/* Mobile: giờ nằm trên tên lớp để tên có đủ bề ngang cạnh nút; từ sm giờ thành cột riêng bên trái. */}
              <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                <span className={past ? "block text-sm tabular-nums text-muted-foreground sm:w-24 sm:shrink-0" : "block text-sm font-medium tabular-nums text-foreground sm:w-24 sm:shrink-0"}>
                  {item.timeLabel ?? timeRangeLabel(item.start, item.end)}
                </span>
                <div className="min-w-0 sm:flex-1">
                  <p className="line-clamp-2 break-words text-sm font-medium text-foreground sm:line-clamp-1">{item.title}</p>
                  {item.detail && <p className="truncate text-xs text-muted-foreground">{item.detail}</p>}
                </div>
              </div>
              <div className="shrink-0">{item.action}</div>
            </li>
          );
        })}
      </ul>
      {(rest > 0 || footerLink) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
          {rest > 0 && moreHref ? (
            <a href={moreHref} className="font-medium text-primary-600 hover:underline dark:text-primary-400">
              + {rest} {unit} nữa
            </a>
          ) : rest > 0 ? (
            <span className="text-muted-foreground">+ {rest} {unit} nữa</span>
          ) : (
            <span />
          )}
          {footerLink && (
            <Link href={footerLink.href} className="font-medium text-primary-600 hover:underline dark:text-primary-400">
              {footerLink.label}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
