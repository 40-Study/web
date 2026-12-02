import Link from "next/link";
import type { ReactNode } from "react";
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
}

const WEEKDAY_FULL = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];

interface TeacherTodaySessionsProps {
  items: TodaySessionItem[];
  now: Date;
  /** Số dòng tối đa; phần còn lại gộp thành "+N buổi nữa". */
  limit?: number;
  /** Link cuối khối (vd. "Xem lịch giảng dạy"); vắng thì không hiện. */
  footerLink?: { href: string; label: string };
}

/** Khối "Hôm nay, thứ Tư 02/12": các buổi dạy trong ngày, sắp theo giờ. Không có buổi nào thì không render. */
export function TeacherTodaySessions({ items, now, limit = 3, footerLink }: TeacherTodaySessionsProps) {
  if (items.length === 0) return null;
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;

  return (
    <section aria-labelledby="teacher-today-heading" className="rounded-xl border bg-card p-4 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="teacher-today-heading" className="flex items-center gap-2 font-semibold text-foreground">
          <CalendarCheck className="h-4 w-4 text-primary-600 dark:text-primary-400" aria-hidden="true" />
          Hôm nay, {WEEKDAY_FULL[now.getDay()]} {format(now, "dd/MM")}
        </h2>
        <span className="text-sm text-muted-foreground">{items.length} buổi</span>
      </div>
      <ul className="divide-y">
        {shown.map((item) => {
          const past = item.end.getTime() <= now.getTime();
          return (
            <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
              <span className={past ? "w-24 shrink-0 text-sm tabular-nums text-muted-foreground" : "w-24 shrink-0 text-sm font-medium tabular-nums text-foreground"}>
                {timeRangeLabel(item.start, item.end)}
              </span>
              <div className="min-w-0 flex-1">
                {/* Mobile: tên lớp dài xuống tối đa 2 dòng thay vì bị cắt sau ~10 ký tự cạnh nút. */}
                <p className="line-clamp-2 break-words text-sm font-medium text-foreground sm:line-clamp-1">{item.title}</p>
                {item.detail && <p className="truncate text-xs text-muted-foreground">{item.detail}</p>}
              </div>
              {item.action}
            </li>
          );
        })}
      </ul>
      {(rest > 0 || footerLink) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
          {rest > 0 ? <span className="text-muted-foreground">+ {rest} buổi nữa</span> : <span />}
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
