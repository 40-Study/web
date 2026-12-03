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
 * Chuẩn hoá chuỗi đang gõ thành bản hiển thị: chỉ giữ chữ số (tối đa 4), tự thêm "0" khi số đầu là 3–9 ("9" → "09"),
 * tự chèn dấu ":" sau 2 số đầu. "1150" → "11:50"; "930" → "09:30"; "11:5" → "11:5". Dán "9:30" / "9.30" / "9h30" → "09:30".
 */
export function maskTimeDraft(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  const separated = /^\s*(\d)\s*[:.hH]/.exec(raw);
  if (separated) digits = `0${digits}`;
  else if (digits[0] !== undefined && digits[0] > "2") digits = `0${digits}`;
  digits = digits.slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/**
 * Khi rời ô: hoàn thiện bản nháp ngắn thành "HH:mm" ("9" → "09:00", "11" → "11:00", "11:5" → "11:05").
 * Trả null khi trống hoặc không thành giờ hợp lệ (vd "25:00", "11:75").
 */
export function completeTimeDraft(raw: string): string | null {
  const masked = maskTimeDraft(raw);
  if (masked === "") return null;
  const [hh = "", mm = ""] = masked.split(":");
  const out = `${hh.padStart(2, "0")}:${mm.padStart(2, "0")}`;
  return isValidTime24h(out) ? out : null;
}

/** Thông báo "giờ kết thúc phải sau giờ bắt đầu", kèm hai giờ đang nhập (24 giờ) để người dùng thấy ngay vì sao sai. */
export function timeOrderMessage(start: string, end: string): string {
  return `Giờ kết thúc ${end} phải sau giờ bắt đầu ${start} (tính theo 24 giờ)`;
}

/** Thông báo thiếu/sai giờ; `which` là "bắt đầu" | "kết thúc". */
export function timeRequiredMessage(which: "bắt đầu" | "kết thúc"): string {
  return `Nhập giờ ${which} dạng 24 giờ HH:mm (vd. 13:30)`;
}
