import { startTimeSentence } from "@/lib/live-session-countdown";

/** Nội dung màn "chưa vào được buổi học". Serializable để server component truyền xuống `RoomUnavailableNotice`. */
export interface RoomUnavailableInfo {
  heading: string;
  detail: string;
  /** Có link "Xem bản ghi của buổi học": chỉ khi buổi đã kết thúc hoặc chưa biết trạng thái. */
  showRecordings: boolean;
  /** Nút quay lại: lịch học (buổi chưa bắt đầu / đã huỷ) hoặc danh sách lớp. */
  backTo: "schedule" | "courses";
  /** Nút "Đăng nhập" (chưa đăng nhập). */
  showLogin: boolean;
}

/** Điều đã biết về buổi: `session` khi đọc được chi tiết buổi, `fetchStatus` là mã HTTP khi không đọc được. */
export interface RoomUnavailableInput {
  session?: { status?: string; scheduled_at?: string | null };
  fetchStatus?: number;
  /** Mã 409 của API tham gia; hiện chỉ `SESSION_FULL` đổi thông điệp (các mã khác đã suy ra được từ trạng thái buổi). */
  joinConflictCode?: string;
}

const GENERIC: RoomUnavailableInfo = {
  heading: "Không thể tham gia buổi học trực tiếp này.",
  detail: "Buổi học có thể chưa bắt đầu, đã kết thúc, hoặc bạn chưa đăng nhập.",
  showRecordings: true,
  backTo: "courses",
  showLogin: false,
};

/**
 * Chọn thông điệp theo LÝ DO không vào được, thay cho một câu chung chung: chưa bắt đầu (kèm giờ bắt đầu, không gợi ý bản
 * ghi vì chưa có), đã kết thúc (có bản ghi), đã huỷ, chưa đăng nhập (401), không tìm thấy (404). Không đọc được gì thì
 * giữ câu chung cũ. Lỗi 403 "không thuộc lớp / bị mời ra" do trang xử lý riêng từ mã của API tham gia.
 */
export function describeRoomUnavailable({ session, fetchStatus, joinConflictCode }: RoomUnavailableInput, now: Date): RoomUnavailableInfo {
  if (joinConflictCode === "SESSION_FULL") {
    return {
      heading: "Phòng học đã đầy.",
      detail: "Số người tham gia đã đạt giới hạn của buổi học. Hãy thử lại sau ít phút.",
      showRecordings: false,
      backTo: "courses",
      showLogin: false,
    };
  }
  if (!session) {
    if (fetchStatus === 401) {
      return {
        heading: "Bạn cần đăng nhập để vào buổi học.",
        detail: "Phiên đăng nhập có thể đã hết hạn. Đăng nhập lại bằng tài khoản đã ghi danh lớp rồi quay về buổi học này.",
        showRecordings: false,
        backTo: "courses",
        showLogin: true,
      };
    }
    if (fetchStatus === 404) {
      return {
        heading: "Không tìm thấy buổi học.",
        detail: "Buổi học không tồn tại, hoặc bạn không có quyền xem buổi học này.",
        showRecordings: false,
        backTo: "courses",
        showLogin: false,
      };
    }
    return GENERIC;
  }

  if (session.status === "scheduled") {
    const startsAt = session.scheduled_at ? new Date(session.scheduled_at).getTime() : NaN;
    const due = !Number.isNaN(startsAt) && startsAt <= now.getTime();
    return {
      heading: "Buổi học chưa bắt đầu.",
      detail: due
        ? "Đã đến giờ học nhưng giảng viên chưa mở lớp. Hãy thử lại sau ít phút."
        : (startTimeSentence(session.scheduled_at, now) ?? "Quay lại khi giảng viên mở lớp."),
      showRecordings: false,
      backTo: "schedule",
      showLogin: false,
    };
  }
  if (session.status === "ended") {
    return {
      heading: "Buổi học đã kết thúc.",
      detail: "Bạn có thể xem lại bản ghi của buổi học nếu giảng viên đã ghi hình.",
      showRecordings: true,
      backTo: "courses",
      showLogin: false,
    };
  }
  if (session.status === "cancelled") {
    return {
      heading: "Buổi học đã bị huỷ.",
      detail: "Giảng viên đã huỷ buổi học này. Xem lịch học để biết buổi tiếp theo.",
      showRecordings: false,
      backTo: "schedule",
      showLogin: false,
    };
  }
  // Buổi đang live mà vẫn không vào được (lỗi tạm thời): không đổ lỗi sang "chưa bắt đầu / đã kết thúc".
  return {
    heading: "Chưa vào được buổi học lúc này.",
    detail: "Buổi học đang diễn ra nhưng kết nối vào phòng chưa thành công. Hãy tải lại trang hoặc thử lại sau ít phút.",
    showRecordings: false,
    backTo: "courses",
    showLogin: false,
  };
}
