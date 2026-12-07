/**
 * Danh sách ngân hàng tại Việt Nam để chọn trong ô "Tên ngân hàng" (ô tài khoản nhận tiền của giảng viên).
 * `name` là tên gọi ngắn và là giá trị được lưu vào `bank_name` (backend chỉ yêu cầu chuỗi không rỗng <= 100 ký tự),
 * nên mọi giá trị cũ gõ tay vẫn hợp lệ. Tên ngắn "MB Bank" khớp bảng BIN trong lib/vietqr.ts.
 */

export interface VietnamBank {
  /** Tên gọi ngắn, cũng là giá trị lưu xuống `bank_name`. */
  name: string;
  /** Mã giao dịch / tên viết tắt thường gặp, dùng để tìm kiếm. */
  code: string;
  fullName: string;
}

export const VIETNAM_BANKS: readonly VietnamBank[] = [
  { name: "Vietcombank", code: "VCB", fullName: "Ngân hàng TMCP Ngoại thương Việt Nam" },
  { name: "VietinBank", code: "CTG", fullName: "Ngân hàng TMCP Công thương Việt Nam" },
  { name: "BIDV", code: "BIDV", fullName: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam" },
  { name: "Agribank", code: "VBA", fullName: "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam" },
  { name: "MB Bank", code: "MB", fullName: "Ngân hàng TMCP Quân đội" },
  { name: "Techcombank", code: "TCB", fullName: "Ngân hàng TMCP Kỹ thương Việt Nam" },
  { name: "ACB", code: "ACB", fullName: "Ngân hàng TMCP Á Châu" },
  { name: "VPBank", code: "VPB", fullName: "Ngân hàng TMCP Việt Nam Thịnh Vượng" },
  { name: "TPBank", code: "TPB", fullName: "Ngân hàng TMCP Tiên Phong" },
  { name: "Sacombank", code: "STB", fullName: "Ngân hàng TMCP Sài Gòn Thương Tín" },
  { name: "HDBank", code: "HDB", fullName: "Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh" },
  { name: "VIB", code: "VIB", fullName: "Ngân hàng TMCP Quốc tế Việt Nam" },
  { name: "SHB", code: "SHB", fullName: "Ngân hàng TMCP Sài Gòn - Hà Nội" },
  { name: "SeABank", code: "SSB", fullName: "Ngân hàng TMCP Đông Nam Á" },
  { name: "OCB", code: "OCB", fullName: "Ngân hàng TMCP Phương Đông" },
  { name: "MSB", code: "MSB", fullName: "Ngân hàng TMCP Hàng Hải Việt Nam" },
  { name: "Eximbank", code: "EIB", fullName: "Ngân hàng TMCP Xuất Nhập khẩu Việt Nam" },
  { name: "LPBank", code: "LPB", fullName: "Ngân hàng TMCP Lộc Phát Việt Nam (LienVietPostBank)" },
  { name: "Nam A Bank", code: "NAB", fullName: "Ngân hàng TMCP Nam Á" },
  { name: "Bac A Bank", code: "BAB", fullName: "Ngân hàng TMCP Bắc Á" },
  { name: "ABBANK", code: "ABB", fullName: "Ngân hàng TMCP An Bình" },
  { name: "BaoViet Bank", code: "BVB", fullName: "Ngân hàng TMCP Bảo Việt" },
  { name: "VietABank", code: "VAB", fullName: "Ngân hàng TMCP Việt Á" },
  { name: "VietBank", code: "VBB", fullName: "Ngân hàng TMCP Việt Nam Thương Tín" },
  { name: "PVcomBank", code: "PVCB", fullName: "Ngân hàng TMCP Đại Chúng Việt Nam" },
  { name: "NCB", code: "NCB", fullName: "Ngân hàng TMCP Quốc Dân" },
  { name: "Kienlongbank", code: "KLB", fullName: "Ngân hàng TMCP Kiên Long" },
  { name: "Saigonbank", code: "SGB", fullName: "Ngân hàng TMCP Sài Gòn Công Thương" },
  { name: "PGBank", code: "PGB", fullName: "Ngân hàng TMCP Thịnh Vượng và Phát triển" },
  { name: "SCB", code: "SCB", fullName: "Ngân hàng TMCP Sài Gòn" },
  { name: "Vietcapital Bank", code: "VCCB", fullName: "Ngân hàng TMCP Bản Việt" },
  { name: "DongA Bank", code: "DOB", fullName: "Ngân hàng TMCP Đông Á" },
  { name: "GPBank", code: "GPB", fullName: "Ngân hàng Thương mại TNHH MTV Dầu Khí Toàn Cầu" },
  { name: "OceanBank", code: "OJB", fullName: "Ngân hàng Thương mại TNHH MTV Đại Dương" },
  { name: "CBBank", code: "CBB", fullName: "Ngân hàng Thương mại TNHH MTV Xây dựng Việt Nam" },
  { name: "Co-opBank", code: "COOPBANK", fullName: "Ngân hàng Hợp tác xã Việt Nam" },
  { name: "VBSP", code: "VBSP", fullName: "Ngân hàng Chính sách xã hội" },
  { name: "Shinhan Bank", code: "SHBVN", fullName: "Ngân hàng TNHH MTV Shinhan Việt Nam" },
  { name: "Woori Bank", code: "WVN", fullName: "Ngân hàng TNHH MTV Woori Việt Nam" },
  { name: "HSBC", code: "HSBC", fullName: "Ngân hàng TNHH MTV HSBC Việt Nam" },
  { name: "Standard Chartered", code: "SCVN", fullName: "Ngân hàng TNHH MTV Standard Chartered Việt Nam" },
  { name: "UOB", code: "UOB", fullName: "Ngân hàng TNHH MTV United Overseas Bank Việt Nam" },
  { name: "Public Bank Vietnam", code: "PBVN", fullName: "Ngân hàng TNHH MTV Public Việt Nam" },
  { name: "CIMB Bank", code: "CIMB", fullName: "Ngân hàng TNHH MTV CIMB Việt Nam" },
  { name: "Hong Leong Bank", code: "HLBVN", fullName: "Ngân hàng TNHH MTV Hong Leong Việt Nam" },
  { name: "IBK Bank", code: "IBK", fullName: "Ngân hàng Công nghiệp Hàn Quốc - Chi nhánh Hà Nội / TP.HCM" },
  { name: "Nonghyup Bank", code: "NHB", fullName: "Ngân hàng Nonghyup - Chi nhánh Hà Nội" },
  { name: "KBank", code: "KBank", fullName: "Ngân hàng Đại chúng TNHH Kasikornbank - Chi nhánh TP.HCM" },
  { name: "Cake by VPBank", code: "CAKE", fullName: "Ngân hàng số Cake by VPBank" },
  { name: "Ubank by VPBank", code: "UBANK", fullName: "Ngân hàng số Ubank by VPBank" },
  { name: "Timo", code: "TIMO", fullName: "Ngân hàng số Timo (hợp tác với Bản Việt)" },
];

/** Bỏ dấu, đ -> d, chữ thường: "Á Châu" khớp "a chau". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}

/** Lọc theo tên ngắn, mã hoặc tên đầy đủ, không phân biệt hoa thường và dấu. Chuỗi rỗng = toàn bộ danh sách. */
export function searchVietnamBanks(query: string, banks: readonly VietnamBank[] = VIETNAM_BANKS): VietnamBank[] {
  const q = fold(query);
  if (!q) return [...banks];
  return banks.filter((bank) => fold(`${bank.name} ${bank.code} ${bank.fullName}`).includes(q));
}
