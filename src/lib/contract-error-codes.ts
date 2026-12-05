/**
 * Mã lỗi của hợp đồng backend QA3 (40-Study/backend#142, #143) và câu tiếng Việt dự phòng cho từng mã.
 * Tách khỏi error-messages.ts để bảng chính chỉ nhận thêm hai dòng trải (`...`), nên các PR khác cùng sửa bảng đó
 * không đụng nhau. Quy ước chung của bảng chính vẫn giữ: câu tiếng Việt của backend được ưu tiên, câu ở đây chỉ
 * dùng khi backend gửi message tiếng Anh hoặc không gửi message.
 */

export const CONTRACT_CODE_MESSAGES: Record<string, string> = {
  // LiveKit chưa cấu hình hoặc không kết nối được: 503 từ /livestream/:id/start và /join (lý do ở `reason`, xem
  // live-start-error-message.ts).
  ERR_LIVE_UNAVAILABLE: "Dịch vụ học trực tuyến hiện chưa sẵn sàng. Vui lòng thử lại sau.",
  // Khoá có phí mà giá <= 0: 400 khi tạo/sửa khoá.
  PAID_COURSE_PRICE_INVALID:
    "Khoá học có phí cần có giá lớn hơn 0. Hãy nhập giá bán hoặc chuyển sang khoá miễn phí.",
  // 422 khi gửi duyệt thiếu ảnh bìa / mô tả / giá. Danh sách mục thiếu do approval-errors.ts ghép từ `missing[]`.
  COURSE_INCOMPLETE: "Khoá học chưa đủ thông tin để gửi duyệt.",
  ROLE_NAME_TAKEN: "Tên vai trò đã tồn tại trong tổ chức.",
  ORG_ROLE_ALREADY_ASSIGNED: "Người này đã giữ vai trò đó trong tổ chức.",
  ERR_INVALID_VOUCHER_CODE:
    "Mã voucher chỉ gồm chữ in hoa không dấu, chữ số, dấu gạch ngang và gạch dưới.",
  // Huỷ đơn (xem cancelOrderErrorMessage trong use-orders.ts cho câu theo ngữ cảnh huỷ).
  ERR_ORDER_ALREADY_PAID: "Đơn hàng này đã được thanh toán.",
  ERR_PAYMENT_PROVIDER_UNAVAILABLE:
    "Ngân hàng đang gặp sự cố nên chưa kiểm tra được giao dịch. Vui lòng thử lại sau ít phút.",
  // "Dạy ngay" (POST /classes/:classId/sessions/start-now).
  ERR_START_NOW_TOO_LATE: "Hôm nay còn dưới 15 phút nên chưa mở được buổi mới. Hãy thêm buổi vào ngày khác.",
  ERR_CLASS_NOT_ACTIVE: "Lớp chưa ở trạng thái hoạt động nên chưa mở phòng được.",
  ERR_CLASS_NO_TEACHER: "Lớp chưa có giảng viên phụ trách nên chưa mở phòng được.",
  // 409 "Dạy ngay": trùng giờ với một buổi khác CỦA LỚP / CỦA GIẢNG VIÊN ở lớp khác (câu của backend được ưu tiên).
  ERR_START_NOW_CLASS_OVERLAP: "Giờ này trùng với một buổi khác của lớp.",
  ERR_START_NOW_TEACHER_OVERLAP: "Giờ này trùng với một buổi khác của bạn ở lớp khác. Hãy kết thúc buổi đang diễn ra hoặc chọn giờ khác.",
  // 503: buổi đã được tạo nhưng phòng chưa mở; body mang session_id để "Thử mở lại" đúng buổi đó.
  ERR_ROOM_NOT_OPEN: "Phòng học chưa mở được. Buổi học đã được tạo, hãy thử lại sau ít giây.",
  // 409: "Thử mở lại" cho buổi không còn diễn ra (hết giờ, bị huỷ).
  ERR_START_NOW_SESSION_GONE: "Buổi học này không còn diễn ra nên không mở lại phòng được. Hãy bấm Dạy ngay để mở buổi mới.",
  // QA7 C14: tạo/sửa vai trò hệ thống trùng tên hoặc tên dành riêng -> 409.
  ERR_ROLE_NAME_EXISTS: "Tên vai trò đã tồn tại, hãy chọn tên khác.",
};

/** Các mã mà message tiếng Việt của backend nói lý do cụ thể hơn câu dự phòng: xét message trước. */
export const CONTRACT_MESSAGE_FIRST_CODES: readonly string[] = [
  "ERR_START_NOW_CLASS_OVERLAP",
  "ERR_START_NOW_TEACHER_OVERLAP",
  "ERR_LIVE_UNAVAILABLE",
  "PAID_COURSE_PRICE_INVALID",
  "COURSE_INCOMPLETE",
  "ROLE_NAME_TAKEN",
  "ORG_ROLE_ALREADY_ASSIGNED",
  "ERR_INVALID_VOUCHER_CODE",
  "ERR_ORDER_ALREADY_PAID",
  "ERR_PAYMENT_PROVIDER_UNAVAILABLE",
  "ERR_ROLE_NAME_EXISTS",
];

/**
 * Lỗi 5xx mà message backend là câu tiếng Việt viết cho người dùng (dịch vụ ngoài chưa sẵn sàng), nên không bị
 * thay bằng câu chung "Có lỗi xảy ra". Chỉ thêm mã vào đây khi handler backend KHÔNG đưa chi tiết kỹ thuật vào message.
 */
const USER_FACING_SERVER_ERROR_CODES: ReadonlySet<string> = new Set([
  "ERR_LIVE_UNAVAILABLE",
  // 502 khi LiveKit từ chối mở phòng: message backend là câu tiếng Việt chung, chi tiết chỉ nằm ở `reason`.
  "ERR_LIVE_ROOM_FAILED",
  "ERR_PAYMENT_PROVIDER_UNAVAILABLE",
  // 503 khi "Dạy ngay" tạo buổi xong mà phòng chưa mở được: message là câu tiếng Việt, không có chi tiết kỹ thuật.
  "ERR_ROOM_NOT_OPEN",
]);

export function isUserFacingServerErrorCode(code: string | undefined): boolean {
  return code !== undefined && USER_FACING_SERVER_ERROR_CODES.has(code);
}
