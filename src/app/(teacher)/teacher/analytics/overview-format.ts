/** Định dạng số liệu cho các biểu đồ tổng quan (tháng, phần trăm, tiền rút gọn). */

/** "2026-09" -> "T9" (nhãn trục); thêm năm khi `withYear`. */
export function monthShort(month: string, withYear = false): string {
  const [y, m] = month.split("-");
  const n = Number(m);
  return withYear ? `T${n}/${y}` : `T${n}`;
}

/** Tỉ lệ 0..1 -> "80%"; null -> "—" (chưa có mẫu, không hiện 0% giả). */
export function formatRate(rate: number | null | undefined): string {
  return rate == null ? "—" : `${Math.round(rate * 100)}%`;
}

/** 1500000 -> "1,5 tr", 750000 -> "750k" (trục tiền VND). */
export function formatCompactVnd(amount: number): string {
  const abs = Math.abs(amount);
  const nf = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
  if (abs >= 1_000_000_000) return `${nf.format(amount / 1_000_000_000)} tỷ`;
  if (abs >= 1_000_000) return `${nf.format(amount / 1_000_000)} tr`;
  if (abs >= 1_000) return `${nf.format(amount / 1_000)}k`;
  return nf.format(amount);
}

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);
}

/** Cắt tên dài trên trục (đủ đọc, tooltip có tên đầy đủ). */
export function truncateLabel(label: string, max = 24): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

/** Chiều cao biểu đồ thanh ngang theo số dòng, tối thiểu để không bị dẹt. */
export function horizontalBarsHeight(rows: number): number {
  return Math.max(180, rows * 40 + 48);
}
