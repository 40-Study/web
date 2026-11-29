/**
 * "Hoàn thành tháng 10/2026" cho thẻ chứng chỉ ở /my-courses và khoá đã học xong ở /profile (một định dạng chung). `month: "short"` của vi-VN cho "thg 10" và bỏ dấu
 * hai chấm thành "Hoàn thành: thg 10 2026" (QA5 S5-08); dạng số tháng/năm đọc rõ và không phụ thuộc ICU.
 * Tháng/năm lấy theo GIỜ VIỆT NAM (như `lib/vn-datetime.ts`), không theo múi giờ trình duyệt: mốc gần nửa đêm ngày cuối
 * tháng ở máy múi giờ khác sẽ lệch sang tháng bên cạnh.
 */
const VN_MONTH_YEAR_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Ho_Chi_Minh",
  month: "numeric",
  year: "numeric",
});

export function formatCompletedMonth(iso: string | Date | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Map(VN_MONTH_YEAR_FORMAT.formatToParts(d).map((p) => [p.type, p.value]));
  return `Hoàn thành tháng ${parts.get("month")}/${parts.get("year")}`;
}
