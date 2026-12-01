/**
 * Một cách hiển thị điểm cho mọi màn (giảng viên, học viên, phụ huynh): số kiểu Việt, dấu phẩy thập phân,
 * bỏ số 0 thừa ("8,5", "10", "7,25"). Trước đây bảng chấm in thẳng số JS ("8.5/10") trong khi thẻ của
 * học viên in "8,5/10" và ô nhập gợi ý "Ví dụ 8,5".
 */

// Không nhóm hàng nghìn: "1.000" sẽ bị đọc lại thành 1 khi đổ vào ô nhập điểm (parseScoreInput).
const scoreFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, useGrouping: false });

/** 8.5 -> "8,5". */
export function formatScoreVi(value: number): string {
  return scoreFormat.format(value);
}

/** 8.5, 10 -> "8,5/10". Không có thang (null/0) -> chỉ điểm. */
export function formatScoreOutOf(score: number, max?: number | null): string {
  const value = formatScoreVi(score);
  return typeof max === "number" && max > 0 ? `${value}/${formatScoreVi(max)}` : value;
}
