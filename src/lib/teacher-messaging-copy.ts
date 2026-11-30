/** Câu chữ dùng chung cho các điểm vào nhắn tin của giáo viên (một nguồn duy nhất). */

/** Backend từ chối 403 khi nhắn học viên: không còn trong lớp/khoá của giáo viên. */
export const TEACHER_FORBIDDEN_MESSAGE = "Không thể nhắn: người này không còn trong lớp hoặc khoá bạn dạy.";

/** Backend từ chối 403 khi nhắn phụ huynh: tắt quyền liên hệ hoặc liên kết hết hiệu lực. */
export const PARENT_FORBIDDEN_MESSAGE =
  "Không thể nhắn: phụ huynh đã tắt quyền liên hệ giáo viên hoặc liên kết không còn hiệu lực.";

export const BLOCKED_TOOLTIP = "Không thể nhắn vì một trong hai bên đã chặn";
