import { CalendarDays } from "lucide-react";
import { formatNextSession, formatScheduleLine } from "@/lib/class-selection";
import { toDateOnly } from "@/lib/class-schedule-validation";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import type { OpenClass } from "@/services/open-class.service";

interface CheckoutClassSummaryProps {
  /** Tên lớp đã chọn (luôn có khi hiện khối này). */
  className: string;
  /** Chi tiết lớp từ danh sách lớp đang mở (đã có sẵn ở bộ chọn lớp): thiếu thì chỉ hiện tên lớp. */
  openClass?: OpenClass | null;
}

/**
 * Tóm tắt lớp học người mua đã chọn, hiện ở hộp xác nhận mua và trang /checkout: tên lớp, lịch học hằng tuần và buổi đầu
 * (hoặc buổi tới). Dữ liệu lấy từ `OpenClass` đã tải để chọn lớp, không gọi lại API.
 */
export function CheckoutClassSummary({ className, openClass }: CheckoutClassSummaryProps) {
  const schedules = openClass?.schedules ?? [];
  const next = openClass?.next_session ?? null;
  const startDate = toDateOnly(openClass?.start_date);
  return (
    <div className="mt-1 space-y-0.5 text-xs text-muted-foreground" data-testid="checkout-class-summary">
      <p className="flex items-center gap-1 font-medium text-foreground/85">
        <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Lớp: {className}
      </p>
      {schedules.length > 0 && (
        <ul>
          {schedules.map((s) => (
            <li key={`${s.day_of_week}-${s.start_time}`}>{formatScheduleLine(s)}</li>
          ))}
        </ul>
      )}
      {next ? (
        <p>Buổi tới: {formatNextSession(next)}</p>
      ) : startDate ? (
        <p>Khai giảng: {formatVnDateOnly(startDate)}</p>
      ) : schedules.length === 0 ? (
        <p>Chưa có lịch học, giáo viên sẽ cập nhật sau.</p>
      ) : null}
    </div>
  );
}
