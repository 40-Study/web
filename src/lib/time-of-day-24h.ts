/**
 * Giờ trong ngày dạng 24 giờ "HH:mm" (00:00–23:59), không phụ thuộc locale của trình duyệt/hệ điều hành.
 * Dùng cho ô nhập giờ của lịch học/buổi học: <input type="time"> hiện SA/CH theo locale nên "12:50 SA" thực ra là 00:50.
 */

const TIME_24H = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "HH:mm" hợp lệ (đủ 2 chữ số, giờ 00–23, phút 00–59). */
export function isValidTime24h(value: string): boolean {
  return TIME_24H.test(value);
}

/** Số phút kể từ 00:00, hoặc null khi không phải "HH:mm" hợp lệ. */
export function timeToMinutes(value: string): number | null {
  const m = TIME_24H.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * Chuẩn hoá chuỗi vừa gõ thêm ký tự thành bản hiển thị: chỉ giữ chữ số (tối đa 4), tự thêm "0" khi số đầu là 3–9
 * ("9" → "09"), tự chèn ":" sau 2 số đầu. "1150" → "11:50"; "930" → "09:30"; "11:5" → "11:5".
 * Không dùng khi xoá ký tự: xem `sanitizeAfterDeletion`.
 */
export function maskTimeDraft(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits[0] !== undefined && digits[0] > "2") digits = `0${digits}`;
  digits = digits.slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/**
 * Sau khi xoá ký tự (Backspace/Delete/cắt) chỉ lọc ký tự lạ, KHÔNG thêm số 0 hay đổi vị trí ":" — để "11:50" xoá số "1"
 * đầu ra "1:50" (đánh dấu sai, gõ lại "1" là xong) chứ không âm thầm thành "01:50" và nhảy con trỏ.
 */
export function sanitizeAfterDeletion(raw: string): string {
  return raw.replace(/[^\d:]/g, "").slice(0, 5);
}

/**
 * Chuyển văn bản được dán thành bản nháp 24 giờ. Nhận "11:50", "9:30", "9h30", "1150" và giờ 12 giờ có hậu tố
 * SA/CH/AM/PM ("12:50 SA" → "00:50", "1:30 CH" → "13:30"). Văn bản khác (có chữ lạ, giờ 12 giờ ngoài 1–12) → null.
 */
export function parsePastedTime(text: string): string | null {
  const t = text.trim();
  const twelve = /^(\d{1,2})\s*(?:[:.hH]\s*(\d{1,2}))?\s*(SA|CH|AM|PM|A\.M\.|P\.M\.)$/i.exec(t);
  if (twelve) {
    const h12 = Number(twelve[1]);
    if (h12 < 1 || h12 > 12) return null;
    const pm = /^(CH|PM|P)/i.test(twelve[3]);
    const hh = (h12 % 12) + (pm ? 12 : 0);
    const out = `${String(hh).padStart(2, "0")}:${(twelve[2] ?? "00").padStart(2, "0")}`;
    return isValidTime24h(out) ? out : null;
  }
  const sep = /^(\d{1,2})\s*[:.hH]\s*(\d{0,2})$/.exec(t);
  if (sep) return `${sep[1].padStart(2, "0")}${sep[2] ? ":" + sep[2] : ""}`;
  if (/^\d{1,4}$/.test(t)) return maskTimeDraft(t);
  return null;
}

/** Thông báo "giờ kết thúc phải sau giờ bắt đầu", kèm hai giờ đang nhập (24 giờ) để người dùng thấy ngay vì sao sai. */
export function timeOrderMessage(start: string, end: string): string {
  return `Giờ kết thúc ${end} phải sau giờ bắt đầu ${start} (tính theo 24 giờ)`;
}

/** Thông báo thiếu/sai giờ; `which` là "bắt đầu" | "kết thúc". */
export function timeRequiredMessage(which: "bắt đầu" | "kết thúc"): string {
  return `Nhập giờ ${which} dạng 24 giờ HH:mm (vd. 13:30)`;
}
