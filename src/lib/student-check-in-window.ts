/**
 * Khi nào học viên được mời bấm "Check-in" cho một buổi học. MỌI trang (khối "Hôm nay" ở trang chủ và Lịch học, khối
 * "Buổi học hôm nay" ở Chuyên cần) dùng chung cửa sổ này để cùng một buổi không lúc thì "chưa mở", lúc thì có nút.
 *
 * Backend (schedule_service.go StudentCheckIn) cho check-in suốt NGÀY của buổi (giờ VN), buổi chưa huỷ/kết thúc. Mời
 * check-in từ 8 giờ sáng hay 2 tiếng trước giờ học là sai lúc, nên UI mở từ `CHECK_IN_OPENS_BEFORE_MINUTES` phút trước giờ
 * bắt đầu. Sau giờ kết thúc vẫn cho check-in muộn ("Check-in (muộn)") tới hết ngày của buổi, như backend; sang ngày sau
 * thì đóng.
 *
 * Mọi mốc giờ là "giờ tường" VN (cùng hệ giờ với lịch, xem `toVnWallClock`).
 */
export const CHECK_IN_OPENS_BEFORE_MINUTES = 30;

export type CheckInWindowState =
  /** Chưa tới cửa sổ: hiện giờ mở check-in. */
  | { kind: "not-yet"; opensAt: Date }
  /** Trong cửa sổ, chưa check-in: hiện nút Check-in. */
  | { kind: "open" }
  /** Qua giờ kết thúc, vẫn trong ngày của buổi, chưa check-in: nút "Check-in (muộn)" (backend vẫn nhận). */
  | { kind: "late" }
  /** Đã check-in, chưa check-out: hiện nút Check-out. */
  | { kind: "checked-in" }
  /** Đã check-out: xong. */
  | { kind: "done" }
  /** Đã sang ngày sau buổi mà chưa check-in, hoặc buổi đã kết thúc/huỷ: không còn hành động. */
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
  const dayEnd = new Date(input.start.getFullYear(), input.start.getMonth(), input.start.getDate() + 1);
  if (now.getTime() >= dayEnd.getTime()) return { kind: "closed" };
  if (now.getTime() >= input.end.getTime()) return { kind: "late" };
  const opensAt = new Date(input.start.getTime() - CHECK_IN_OPENS_BEFORE_MINUTES * 60_000);
  if (now.getTime() < opensAt.getTime()) return { kind: "not-yet", opensAt };
  return { kind: "open" };
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Dòng chữ thay cho nút khi chưa/không còn check-in được. "Mở check-in lúc 18:30" (không phải "Check-in từ…", đọc như
 * "chưa được phép") để học viên biết nút sẽ tự hiện đúng giờ. `null` khi có nút (open / late / checked-in).
 */
export function checkInHint(state: CheckInWindowState): string | null {
  switch (state.kind) {
    case "not-yet":
      return `Mở check-in lúc ${pad(state.opensAt.getHours())}:${pad(state.opensAt.getMinutes())}`;
    case "done":
      return "Đã điểm danh";
    case "closed":
      return "Đã hết giờ check-in";
    default:
      return null;
  }
}

/** "2026-12-02" (hoặc ISO có giờ) + "19:00" -> Date giờ tường VN, cùng hệ giờ với `toVnWallClock`. */
export function vnWallClockAt(ymd: string, hhmm: string): Date {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return new Date(y, m - 1, d, h, mi);
}
