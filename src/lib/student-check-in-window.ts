/**
 * Khi nào khối "Hôm nay" của học viên mời bấm "Check-in" cho một buổi học.
 *
 * Backend (schedule_service.go StudentCheckIn) cho check-in suốt NGÀY của buổi (giờ VN), buổi chưa huỷ/kết thúc. Trên
 * trang chủ, mời check-in từ 8 giờ sáng hay 2 tiếng trước giờ học là sai lúc, nên UI chỉ mời trong cửa sổ quanh giờ học:
 * từ `CHECK_IN_OPENS_BEFORE_MINUTES` phút trước giờ bắt đầu tới giờ kết thúc. Trang Chuyên cần vẫn cho check-in cả ngày.
 *
 * Mọi mốc giờ là "giờ tường" VN (cùng hệ giờ với lịch, xem `toVnWallClock`).
 */
export const CHECK_IN_OPENS_BEFORE_MINUTES = 30;

export type CheckInWindowState =
  /** Chưa tới cửa sổ: hiện giờ mở check-in. */
  | { kind: "not-yet"; opensAt: Date }
  /** Trong cửa sổ, chưa check-in: hiện nút Check-in. */
  | { kind: "open" }
  /** Đã check-in, chưa check-out: hiện nút Check-out. */
  | { kind: "checked-in" }
  /** Đã check-out: xong. */
  | { kind: "done" }
  /** Buổi đã qua giờ mà chưa check-in, hoặc buổi đã kết thúc/huỷ: không còn hành động. */
  | { kind: "closed" };

export interface CheckInWindowInput {
  start: Date;
  end: Date;
  /** Trạng thái buổi từ thời khoá biểu: buổi "completed"/"cancelled" không check-in được nữa. */
  sessionStatus?: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
}

export function checkInWindow(input: CheckInWindowInput, now: Date): CheckInWindowState {
  if (input.checkedOutAt) return { kind: "done" };
  if (input.checkedInAt) return { kind: "checked-in" };
  if (input.sessionStatus === "completed" || input.sessionStatus === "cancelled") return { kind: "closed" };
  if (now.getTime() >= input.end.getTime()) return { kind: "closed" };
  const opensAt = new Date(input.start.getTime() - CHECK_IN_OPENS_BEFORE_MINUTES * 60_000);
  if (now.getTime() < opensAt.getTime()) return { kind: "not-yet", opensAt };
  return { kind: "open" };
}
