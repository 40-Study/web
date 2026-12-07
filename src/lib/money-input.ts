/**
 * Ô nhập tiền VND: hiển thị có dấu chấm ngăn cách hàng nghìn ("1.500.000") nhưng giá trị trao cho form / API luôn là
 * chuỗi số thuần ("1500000"). Chỉ nhận số nguyên không âm (VND không có phần lẻ).
 */

/** Giữ lại đúng các chữ số, bỏ dấu chấm / phẩy / khoảng trắng / chữ; bỏ số 0 đứng đầu ("007" -> "7"), "0" giữ nguyên. */
export function toPlainMoneyDigits(text: string): string {
  const digits = text.replace(/\D/g, "");
  return digits.replace(/^0+(?=\d)/, "");
}

/** "1500000" -> "1.500.000". Chuỗi rỗng giữ rỗng. Nhận cả chuỗi đã có dấu chấm. */
export function formatMoneyDigits(value: string): string {
  return toPlainMoneyDigits(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Số chữ số nằm trước vị trí con trỏ: dùng để đặt lại con trỏ sau khi chèn / bớt dấu chấm. */
export function countDigitsBefore(text: string, caret: number): number {
  return text.slice(0, caret).replace(/\D/g, "").length;
}

/** Vị trí con trỏ trong chuỗi đã định dạng sao cho phía trước có đúng `digitCount` chữ số. */
export function caretForDigitCount(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) seen += 1;
    if (seen === digitCount) return i + 1;
  }
  return formatted.length;
}
