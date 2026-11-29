/**
 * Sinh chuỗi VietQR (chuẩn EMVCo QR của Napas 247) cho chuyển khoản nhanh 24/7.
 *
 * Tự dựng chuỗi tại trình duyệt thay vì gọi ảnh từ dịch vụ ngoài (img.vietqr.io): không gửi số tài
 * khoản, số tiền, mã đơn ra bên thứ ba và vẫn chạy khi mạng chặn domain đó.
 *
 * Cấu trúc (mỗi trường = ID 2 số + độ dài 2 số + giá trị):
 *   00 "01" phiên bản · 01 "12" QR động (có số tiền) · 38 thông tin người nhận Napas
 *   (00 AID A000000727, 01 {00 BIN ngân hàng, 01 số tài khoản}, 02 QRIBFTTA = chuyển tới tài khoản)
 *   · 53 "704" VND · 54 số tiền · 58 "VN" · 62.08 nội dung · 63 CRC16-CCITT.
 */

const NAPAS_AID = "A000000727";
const SERVICE_TO_ACCOUNT = "QRIBFTTA";

/** EMVCo giới hạn nội dung (62.08) 25 ký tự; dài hơn app ngân hàng có thể cắt mất mã đối soát. */
export const VIETQR_MAX_PURPOSE_LENGTH = 25;

/**
 * Hệ thống chỉ đối soát sao kê MB Bank (backend/transaction/grpc_server.py), nên chỉ cần BIN của MB.
 * Ngân hàng khác không có trong bảng → không vẽ QR, học viên vẫn chuyển khoản theo thông tin chữ.
 */
const BANK_BINS: Record<string, string> = {
  mbbank: "970422",
  mb: "970422",
  militarybank: "970422",
  nganhangquandoi: "970422",
};

function normalizeBankName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function resolveBankBin(bankName: string): string | null {
  return BANK_BINS[normalizeBankName(bankName)] ?? null;
}

function field(id: string, value: string): string {
  return id + String(value.length).padStart(2, "0") + value;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) theo EMVCo, trả 4 ký tự hex in hoa. */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface VietQrInput {
  bankName: string;
  accountNumber: string;
  /** Backend trả decimal dạng chuỗi ("150000") dù type khai là number, nên nhận cả hai. */
  amount: number | string;
  purpose: string;
}

/**
 * Trả chuỗi VietQR, hoặc null khi không an toàn để vẽ: ngân hàng không có BIN, số tài khoản không
 * phải chữ số, số tiền không phải số nguyên dương, hoặc nội dung rỗng / quá 25 ký tự / có ký tự
 * ngoài ASCII in được (app ngân hàng có thể đổi nội dung → không khớp được mã thanh toán).
 */
export function buildVietQrPayload({ bankName, accountNumber, amount: rawAmount, purpose }: VietQrInput): string | null {
  const bin = resolveBankBin(bankName);
  const account = accountNumber.replace(/\s/g, "");
  if (!bin || !/^\d{1,19}$/.test(account)) return null;
  const amount = Number(rawAmount);
  if (!Number.isInteger(amount) || amount <= 0) return null;
  if (!purpose || purpose.length > VIETQR_MAX_PURPOSE_LENGTH || !/^[\x20-\x7e]+$/.test(purpose)) return null;

  const merchant = field("00", NAPAS_AID) + field("01", field("00", bin) + field("01", account)) + field("02", SERVICE_TO_ACCOUNT);
  const body =
    field("00", "01") +
    field("01", "12") +
    field("38", merchant) +
    field("53", "704") +
    field("54", String(amount)) +
    field("58", "VN") +
    field("62", field("08", purpose)) +
    "6304";
  return body + crc16Ccitt(body);
}
