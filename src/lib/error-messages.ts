/**
 * Chuyển lỗi API sang thông báo tiếng Việt cho người dùng (QA vòng 2: N9, P-N1, N-13).
 *
 * TẠI SAO dịch ở tầng hiển thị, không dịch ngay trong api-client: vài nơi đang nhận diện lỗi bằng
 * chính chuỗi tiếng Anh của backend (`use-wallet.ts` map theo `error.message`,
 * `translateOtpErrorMessage`, `apply-teacher-button.tsx` regex /already have/). Đổi `message` ở
 * nguồn sẽ âm thầm làm hỏng các nơi đó. Nơi nào HIỂN THỊ lỗi thì gọi `getErrorMessage(error)`.
 *
 * Thứ tự tra: `code` riêng → chuỗi khớp chính xác → message đã có dấu tiếng Việt → mẫu → `code`
 * chung (ERR_VALIDATION, ERR_NOT_FOUND...) → `fallback` của nơi gọi → câu Việt chung theo HTTP
 * status. Chuỗi tiếng Anh không có trong bảng (lý do nghiệp vụ hay chi tiết kỹ thuật như "invalid
 * UUID length: 14") KHÔNG bao giờ được in ra.
 *
 * Khoá của bảng phải là CHUỖI backend thật sự gửi tới client qua `data.error || data.message`.
 * Vài handler đặt mã máy vào `error` (withdrawal_handler.go, admin_order_handler.go) hoặc
 * `message` ("LESSON_LOCKED"), nên khoá là mã máy chứ không phải câu tiếng Anh của service.
 */

import { ApiError, NetworkError, RateLimitError } from "./errors";
import { ACCOUNT_DELETED_CODE, ACCOUNT_DELETED_MESSAGE } from "./errors";
import { USERNAME_TAKEN_MESSAGE } from "./user-name";
import {
  CONTRACT_CODE_MESSAGES,
  CONTRACT_MESSAGE_FIRST_CODES,
  isUserFacingServerErrorCode,
} from "./contract-error-codes";
import { QA8_TEACHER_CODE_MESSAGES, QA8_TEACHER_MESSAGE_FIRST_CODES } from "./qa8-teacher-error-codes";
import { ASSIGNMENT_MANAGE_CODE_MESSAGES, ASSIGNMENT_MANAGE_MESSAGE_FIRST_CODES } from "./assignment-manage-error-codes";
import {
  ALREADY_ENROLLED_CODE,
  ALREADY_ENROLLED_MESSAGE,
  COURSE_HAS_OPEN_CLASS_CODE,
  COURSE_NO_OPEN_CLASS_CODE,
  COURSE_NOT_COHORT_CODE,
  HAS_OPEN_CLASS_MESSAGE,
  NO_OPEN_CLASS_MESSAGE,
  NOT_COHORT_MESSAGE,
} from "./course-delivery-mode";

export const GENERIC_ERROR_MESSAGE = "Có lỗi xảy ra, vui lòng thử lại";
export const NETWORK_ERROR_MESSAGE = "Mất kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.";
export const SESSION_EXPIRED_MESSAGE = "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại";
/** Cùng lỗi 401 nhưng người dùng CHƯA từng đăng nhập: "hết hạn" sai sự thật (G-03, QA3 261104). */
export const LOGIN_REQUIRED_MESSAGE = "Vui lòng đăng nhập để thực hiện thao tác này";
const FORBIDDEN_MESSAGE = "Bạn không có quyền thực hiện thao tác này";
const NOT_FOUND_MESSAGE = "Không tìm thấy dữ liệu, có thể đã bị xoá";
const INVALID_INPUT_MESSAGE = "Dữ liệu gửi lên không hợp lệ, vui lòng kiểm tra lại";
// 409 = xung đột với trạng thái hiện có (đã có trong giỏ, đã đánh giá...). KHÔNG nói "dữ liệu vừa
// thay đổi, tải lại trang": câu đó sai sự thật với phần lớn lỗi 409 của backend (review PR #33).
const CONFLICT_MESSAGE = "Thao tác xung đột với dữ liệu hiện có";

/** Heuristic dùng chung với query-state.tsx / approval-errors.ts: lỗi kỹ thuật gần như luôn ASCII. */
export const HAS_VIETNAMESE_DIACRITICS = /[à-ỹÀ-Ỹ]/;

const CODE_MESSAGES: Record<string, string> = {
  ...CONTRACT_CODE_MESSAGES,
  ACCOUNT_LOCKED: "Tài khoản đã bị khoá. Vui lòng liên hệ quản trị viên.",
  ROLE_IN_USE: "Vai trò này vẫn đang được gán cho thành viên. Hãy gỡ vai trò khỏi các thành viên trước khi xoá.",
  // A1 (QA 261008): DELETE built-in system role trả 409 `SYSTEM_ROLE_PROTECTED` — vai trò nền tảng,
  // không xoá được. Backend nói rõ ở câu này nên UI hiện thẳng nó thay vì câu 409 chung.
  SYSTEM_ROLE_PROTECTED: "Đây là vai trò hệ thống dựng sẵn, không thể xoá. Chỉ có thể xoá vai trò tự tạo.",
  // Ghi vào lớp lưu trữ (409): message của backend là lý do thật nên được ưu tiên (GENERIC_CODES), câu này chỉ là dự phòng.
  CLASS_ARCHIVED: "Lớp đã lưu trữ nên chỉ xem được. Hãy mở lại lớp để chỉnh sửa.",
  // Chốt 05/12/2026: bảo vệ học viên đã vào lớp (backend có câu tiếng Việt, được ưu tiên; câu dưới là dự phòng).
  CLASS_STUDENT_REMOVE_FORBIDDEN: "Giảng viên và tổ chức không được gỡ học viên khỏi lớp.",
  CLASS_STUDENT_PAID: "Học viên đã thanh toán khoá học của lớp này nên không thể gỡ khỏi lớp.",
  CLASS_HAS_STUDENTS: "Lớp đang có học viên nên không thể đóng hoặc xoá. Lớp đã qua ngày kết thúc thì có thể lưu trữ.",
  CLASS_HAS_PAID_STUDENTS: "Lớp có học viên đã thanh toán khoá học nên không thể đóng hoặc xoá.",
  CLASS_END_DATE_PAST_WITH_STUDENTS: "Lớp đang có học viên nên không thể đặt ngày kết thúc về quá khứ.",
  // Sổ điểm theo cột (backend grades.column_id, 409). Message backend là tiếng Anh nên câu của web luôn được dùng.
  // POST /reports (400): cùng người báo cáo cùng đối tượng lần thứ hai. Message backend là tiếng Anh nên câu của web luôn được dùng.
  ERR_REPORT_DUPLICATE: "Bạn đã báo cáo nội dung này rồi. Đội ngũ kiểm duyệt sẽ xem xét báo cáo trước đó.",
  GRADE_ALREADY_IN_COLUMN: "Học viên đã có điểm ở cột này. Hãy sửa điểm hiện có thay vì nhập điểm mới.",
  GRADES_FINALIZED: "Điểm của lớp đã chốt nên không thể sửa điểm, cột điểm hay điểm tổng kết nữa.",
  NO_GRADES_TO_FINALIZE: "Chưa có học viên nào có điểm nên chưa thể chốt điểm tổng kết.",
  GRADE_COLUMN_HAS_GRADES:
    "Cột điểm này đã có điểm. Không thể xoá cột, và muốn đổi điểm tối đa thì cần xác nhận (điểm đã nhập giữ nguyên).",
  // Chọn lớp khi mua/ghi danh (contract class-selection): lớp vừa hết chỗ (409) hoặc không còn mở (400). Câu của web là lý do
  // đủ rõ; nơi gọi tự nêu tên lớp khi biết (lib/class-selection.ts).
  CLASS_FULL: "Lớp này vừa hết chỗ. Vui lòng chọn lớp khác.",
  CLASS_NOT_OPEN: "Lớp này không còn mở đăng ký. Vui lòng chọn lớp khác.",
  // Hình thức học (contract course-delivery-mode): khoá học theo lớp chưa có lớp mở thì không mua được, chỉ đăng ký nhận thông báo khai giảng.
  [COURSE_NO_OPEN_CLASS_CODE]: NO_OPEN_CLASS_MESSAGE,
  [COURSE_HAS_OPEN_CLASS_CODE]: HAS_OPEN_CLASS_MESSAGE,
  [COURSE_NOT_COHORT_CODE]: NOT_COHORT_MESSAGE,
  [ALREADY_ENROLLED_CODE]: ALREADY_ENROLLED_MESSAGE,
  // Khoá đã lưu trữ (archived) ngừng bán: giỏ hàng, mua và ghi danh mới trả 409 này; người đã ghi danh vẫn học được.
  COURSE_NOT_FOR_SALE: "Khoá học này đã ngừng bán nên không thể thêm vào giỏ hàng, mua hoặc ghi danh mới.",
  // Thành viên tổ chức (backend song song thêm 2 mã 409 này kèm câu tiếng Việt; GENERIC_CODES để câu của backend được ưu tiên).
  ORG_ROLE_ALREADY_ASSIGNED: "Người này đã giữ vai trò đó trong tổ chức.",
  ROLE_NAME_TAKEN: "Tên vai trò đã tồn tại trong tổ chức.",
  // Backend #146: tên vai tổ chức không được trùng tên vai hệ thống (tạo, đổi tên, khôi phục); vai trùng tên còn sót
  // trong DB thì không chọn được lúc select-role/switch-role. Message của backend là tiếng Anh nên dùng câu ở đây.
  ROLE_NAME_RESERVED: "Tên vai này trùng tên vai hệ thống, hãy chọn tên khác.",
  ORG_ROLE_NAME_RESERVED: "Vai này có tên trùng vai hệ thống nên không dùng được. Hãy liên hệ chủ tổ chức.",
  // GD0 (backend B0a/B0d): vai Chủ tổ chức chỉ đổi qua chuyển quyền sở hữu; tổ chức luôn còn ít nhất một chủ.
  USE_OWNERSHIP_TRANSFER:
    "Không thể gán hoặc gỡ vai Chủ tổ chức ở đây. Chủ tổ chức hiện tại cần dùng chức năng chuyển quyền sở hữu tổ chức.",
  LAST_ORG_OWNER: "Tổ chức phải còn ít nhất một Chủ tổ chức. Hãy chuyển quyền sở hữu cho người khác trước khi gỡ.",
  ORG_OWNER_ROLE_LOCKED: "Vai Chủ tổ chức do hệ thống quản lý: không thể đổi tên, xoá hay sửa quyền của vai này.",
  TEACHER_NOT_ORG_MEMBER: "Giảng viên này chưa là thành viên của tổ chức. Hãy thêm họ vào tổ chức trước khi gán vào lớp.",
  // Chấm code (backend #181): backend gửi câu tiếng Việt (ưu tiên qua GENERIC_CODES, vd. số ngày nộp muộn tối đa);
  // các câu dưới chỉ là dự phòng khi message trống hoặc không phải tiếng Việt.
  ASSIGNMENT_DEADLINE_PASSED: "Bài tập đã quá hạn nộp.",
  ASSIGNMENT_LATE_WINDOW_CLOSED: "Đã hết thời gian nộp muộn cho bài tập này.",
  JUDGE_BUSY: "Bài nộp trước đang được chấm. Chờ có kết quả rồi hãy gửi tiếp.",
  // Học viên gặp mã này khi nộp bài chưa có test; giảng viên lúc công bố nhận câu riêng của backend (ưu tiên).
  ASSIGNMENT_NO_TEST_CASES: "Bài tập này chưa có test để chấm. Hãy báo giáo viên.",
  ERR_UNAUTHORIZED: SESSION_EXPIRED_MESSAGE,
  ERR_FORBIDDEN: FORBIDDEN_MESSAGE,
  ERR_NOT_FOUND: NOT_FOUND_MESSAGE,
  ERR_INVALID_ID: INVALID_INPUT_MESSAGE,
  ERR_INVALID_REQUEST: INVALID_INPUT_MESSAGE,
  ERR_INVALID_BODY: INVALID_INPUT_MESSAGE,
  ERR_VALIDATION: INVALID_INPUT_MESSAGE,
  // Mã chung theo status của backend #216 (lỗi Go/Fiber không có mã riêng); message backend (nếu có) được ưu tiên qua GENERIC_CODES.
  ERR_METHOD_NOT_ALLOWED: "Thao tác này không được hỗ trợ.",
  ERR_TIMEOUT: "Yêu cầu mất quá nhiều thời gian, vui lòng thử lại.",
  ERR_UNSUPPORTED_MEDIA_TYPE: "Định dạng dữ liệu gửi lên không được hỗ trợ.",
  ERR_UPGRADE_REQUIRED: "Địa chỉ này chỉ nhận kết nối thời gian thực (WebSocket).",
  ERR_NOT_IMPLEMENTED: "Chức năng này chưa được hỗ trợ.",
  HARD_DELETE_FORBIDDEN: FORBIDDEN_MESSAGE,
  INVALID_COURSE_STATUS: "Trạng thái khoá học đã thay đổi. Vui lòng tải lại trang.",
  COURSE_STATUS_CHANGE_NOT_ALLOWED: "Không thể đổi trạng thái trực tiếp, hãy dùng chức năng gửi duyệt.",
  APPLICATION_NOT_PENDING: "Hồ sơ không còn ở trạng thái chờ duyệt. Vui lòng tải lại trang.",
  APPLICATION_NOT_REJECTED: "Chỉ có thể nộp lại hồ sơ đang bị từ chối.",
  APPLICATION_UNDER_REVIEW: "Hồ sơ của bạn đang chờ duyệt.",
  RESUBMISSION_LIMIT_REACHED: "Bạn đã nộp lại quá số lần cho phép. Vui lòng liên hệ hỗ trợ.",
  // F-02: voucher chỉ áp dụng cho đơn đầu tiên (409). Backend gửi sẵn câu tiếng Việt này; mã để dự phòng khi message đổi.
  VOUCHER_FIRST_ORDER_ONLY: "Mã giảm giá này chỉ áp dụng cho đơn hàng đầu tiên của bạn",
  // ── Nhóm (plans/260930-groups-friends/contract-api.md §2) ──
  GROUP_ALREADY_MEMBER: "Bạn đã là thành viên của nhóm này",
  GROUP_BANNED: "Bạn đã bị cấm khỏi nhóm này",
  GROUP_FULL: "Nhóm đã đủ thành viên",
  GROUP_JOIN_REQUEST_EXISTS: "Bạn đã gửi yêu cầu tham gia nhóm này, đang chờ duyệt",
  GROUP_MEMBER_BANNED: "Người này đang bị cấm khỏi nhóm",
  GROUP_INVITE_NOT_ALLOWED: "Bạn chưa có quan hệ hợp lệ để mời người này vào nhóm",
  // ── Bạn bè (contract §1) ──
  // FRIEND_REQUEST_NOT_ALLOWED / FRIEND_REQUEST_COOLDOWN cố ý mơ hồ: không được lộ "bị chặn" hay "bị từ chối".
  FRIEND_SELF_REQUEST: "Bạn không thể kết bạn với chính mình",
  FRIEND_ROLE_NOT_ALLOWED: "Tính năng bạn bè chỉ dành cho học viên",
  FRIEND_REQUEST_NOT_ALLOWED: "Không thể gửi lời mời cho người này.",
  FRIEND_USER_NOT_FOUND: "Không tìm thấy người dùng này",
  FRIEND_REQUEST_NOT_FOUND: "Lời mời không còn tồn tại",
  FRIEND_NOT_FOUND: "Hai bạn chưa là bạn bè",
  FRIEND_ALREADY_FRIENDS: "Hai bạn đã là bạn bè",
  FRIEND_REQUEST_EXISTS: "Bạn đã gửi lời mời cho người này, đang chờ phản hồi",
  FRIEND_REQUEST_NOT_PENDING: "Lời mời này đã được xử lý, vui lòng tải lại trang",
  FRIEND_REQUEST_COOLDOWN: "Bạn chưa thể gửi lời mời cho người này lúc này.",
  // DM bị chặn (contract §4): câu cố định, không suy ra ai chặn ai.
  ERR_CONVERSATION_BLOCKED: "Không thể gửi tin nhắn trong cuộc trò chuyện này",
  FRIEND_LIMIT_REACHED: "Một trong hai bạn đã đạt số lượng bạn bè tối đa",
  FRIEND_DAILY_LIMIT_REACHED: "Hôm nay bạn đã gửi đủ lời mời, hãy thử lại vào ngày mai.",
  FRIEND_PENDING_LIMIT_REACHED: "Bạn đang có quá nhiều lời mời chờ phản hồi. Hãy đợi hoặc huỷ bớt lời mời cũ.",
  // ── QA4 giảng viên (hợp đồng backend 1-3, plans/reports/qa4-fix-plan-261124.md) ──
  ERR_ASSIGNMENT_HAS_SUBMISSIONS:
    "Bài tập đã có học viên nộp bài nên không thể xoá. Hãy huỷ công bố nếu muốn ẩn bài tập.",
  ERR_SESSION_NOT_STARTED: "Chưa tới giờ bắt đầu buổi học nên chưa thể điểm danh.",
  // Quyền điểm danh theo buổi: người không liên quan tới lớp (403, trước đây 404) hoặc chỉ có quyền xem (trợ giảng, người tạo lớp, chủ khoá).
  ATTENDANCE_READ_FORBIDDEN: "Bạn không có quyền xem điểm danh của buổi học này.",
  ATTENDANCE_WRITE_FORBIDDEN: "Bạn chỉ có quyền xem điểm danh buổi này.",
  // Điểm danh trùng (409, backend #216): cả khi hai lượt ghi song song. `error` của backend là câu tiếng Anh nên dùng câu này.
  ATTENDANCE_ALREADY_RECORDED: "Học viên này đã được điểm danh ở buổi học này. Hãy sửa bản điểm danh đã có thay vì tạo mới.",
  // Round 2 (R4): huỷ buổi đã bắt đầu (422); trước đó web đã ẩn nút, mã này chỉ gặp khi trang cũ hoặc giờ lệch.
  ERR_SESSION_ALREADY_STARTED: "Buổi học đã bắt đầu nên không thể huỷ. Hãy tải lại lịch để xem trạng thái mới nhất.",
  ERR_DUE_DATE_IN_PAST: "Hạn nộp phải ở tương lai. Hãy chọn lại hạn nộp.",
  // Q4-T13: thêm/sửa nội dung khi khoá đang chờ duyệt (409); message backend là tiếng Anh.
  COURSE_PENDING_REVIEW: "Khoá học đang chờ duyệt nên không thể chỉnh sửa. Hãy rút yêu cầu duyệt trước.",
  // QA6 PG-01 (contract C6): 403 khi vai ĐANG CHỌN là phụ huynh đăng ký / thêm giỏ / tạo đơn / thanh toán.
  ERR_PARENT_CANNOT_PURCHASE:
    "Tài khoản phụ huynh không thể đăng ký hoặc mua khoá học cho chính mình. Hãy chuyển sang vai học viên.",
  // QA8 C23 (A04): vai gán theo tổ chức (Chủ tổ chức) không gán được như vai hệ thống (400).
  ERR_ROLE_NOT_ASSIGNABLE:
    "Vai trò này được gán theo từng tổ chức nên không thể gán như vai hệ thống. Hãy thêm người dùng vào tổ chức ở mục Quản lý tổ chức.",
  ...QA8_TEACHER_CODE_MESSAGES,
  // Quản lý bài tập của giảng viên (backend #251).
  ...ASSIGNMENT_MANAGE_CODE_MESSAGES,
  // ── QA8 khách/phụ huynh (contract C19): đăng ký và PUT /auth/me với tên đăng nhập đã dùng hoặc dành riêng (409). ──
  ERR_USERNAME_EXISTS: USERNAME_TAKEN_MESSAGE,
  // ── QA9 khách/phụ huynh (PG-05): đăng nhập tài khoản đã tự vô hiệu hoá (401), khác ACCOUNT_LOCKED của admin. ──
  [ACCOUNT_DELETED_CODE]: ACCOUNT_DELETED_MESSAGE,
};

// Code chỉ nói LOẠI lỗi, message mới nói lý do (vd. ERR_NOT_FOUND + "Voucher not found",
// ERR_VALIDATION + "bank_name, ... are required"). Với các code này xét message trước.
const GENERIC_CODES = new Set([
  ...CONTRACT_MESSAGE_FIRST_CODES,
  "ERR_UNAUTHORIZED",
  "ERR_FORBIDDEN",
  "ERR_NOT_FOUND",
  "ERR_INVALID_ID",
  "ERR_INVALID_REQUEST",
  "ERR_INVALID_BODY",
  "ERR_VALIDATION",
  "ERR_METHOD_NOT_ALLOWED",
  "ERR_TIMEOUT",
  "ERR_UNSUPPORTED_MEDIA_TYPE",
  "ERR_UPGRADE_REQUIRED",
  "ERR_NOT_IMPLEMENTED",
  "CLASS_ARCHIVED",
  "CLASS_STUDENT_REMOVE_FORBIDDEN",
  "CLASS_STUDENT_PAID",
  "CLASS_HAS_STUDENTS",
  "CLASS_HAS_PAID_STUDENTS",
  "CLASS_END_DATE_PAST_WITH_STUDENTS",
  "ASSIGNMENT_DEADLINE_PASSED",
  "ASSIGNMENT_LATE_WINDOW_CLOSED",
  "JUDGE_BUSY",
  "ASSIGNMENT_NO_TEST_CASES",
  "ORG_ROLE_ALREADY_ASSIGNED",
  "ROLE_NAME_TAKEN",
  ...QA8_TEACHER_MESSAGE_FIRST_CODES,
  ...ASSIGNMENT_MANAGE_MESSAGE_FIRST_CODES,
]);

// Khoá là message backend viết thường (so khớp không phân biệt hoa thường).
const EXACT_MESSAGES: Record<string, string> = {
  // Quản lý lớp (class_service.go, class_repository.go).
  "student is not enrolled in this class": "Học viên này không còn trong lớp",
  "teacher is already assigned to this class": "Giảng viên này đã được gán vào lớp",
  "teacher is not assigned to this class": "Giảng viên này không còn trong lớp",
  "student not found": "Không tìm thấy học viên",
  "teacher not found": "Không tìm thấy giảng viên",
  "incorrect current password": "Mật khẩu hiện tại không đúng",
  "invalid email or password": "Email hoặc mật khẩu không đúng",
  "invalid password": "Mật khẩu không đúng",
  "email already registered": "Email này đã được đăng ký",
  "account is deactivated": "Tài khoản đã bị vô hiệu hoá",
  "user account is inactive": "Tài khoản chưa được kích hoạt hoặc đã bị vô hiệu hoá",
  "cannot lock your own account": "Bạn không thể tự khoá tài khoản của mình",
  "cannot lock/revoke the last active system admin":
    "Không thể khoá hoặc thu hồi quản trị viên cuối cùng của hệ thống",
  "reason is required when locking an account": "Vui lòng nhập lý do khoá tài khoản",
  "reason is required": "Vui lòng nhập lý do",
  "reason must be at most 1000 characters": "Lý do tối đa 1000 ký tự",
  "cannot disconnect last authentication method":
    "Không thể ngắt phương thức đăng nhập cuối cùng của tài khoản",
  "otp has expired": "Mã OTP đã hết hạn, vui lòng bấm \"Gửi lại mã\"",
  "otp not found or expired": "Mã OTP đã hết hạn, vui lòng bấm \"Gửi lại mã\"",
  "invalid otp data": "Mã OTP không hợp lệ, vui lòng thử lại",
  "too many failed attempts, please request a new otp": "Bạn nhập sai quá nhiều lần, vui lòng yêu cầu mã OTP mới",
  "registration request not found or expired, please request again":
    "Yêu cầu đăng ký đã hết hạn, vui lòng đăng ký lại",
  "already enrolled in course": "Bạn đã đăng ký khoá học này",
  "already enrolled in this course": "Bạn đã đăng ký khoá học này",
  "you are already enrolled in this course": "Bạn đã đăng ký khoá học này",
  "course already in cart": "Khoá học đã có trong giỏ hàng",
  "you have already reviewed this course": "Bạn đã đánh giá khoá học này rồi",
  "student is already enrolled in this class": "Học viên này đã có trong lớp",
  "already a member of this group": "Bạn đã là thành viên của nhóm này",
  "you are banned from this group": "Bạn đã bị chặn khỏi nhóm này",
  // Backend chưa gắn `code` GROUP_JOIN_REQUEST_EXISTS (phase 02): tới lúc đó khớp theo câu.
  "you already have a pending join request": "Bạn đã gửi yêu cầu tham gia nhóm này, đang chờ duyệt",
  "contest is full": "Cuộc thi đã đủ người tham gia",
  "contest is not accepting participants": "Cuộc thi hiện không nhận thêm người tham gia",
  "already joined this contest": "Bạn đã tham gia cuộc thi này",
  "you must join the contest before submitting": "Bạn cần tham gia cuộc thi trước khi nộp bài",
  "cannot send gift to yourself": "Không thể tự tặng quà cho chính mình",
  "not enrolled in this course": "Bạn chưa đăng ký khoá học này",
  "not enrolled in the course containing this lesson": "Bạn chưa đăng ký khoá học chứa bài học này",
  "payment required for this course": "Khoá học này cần thanh toán trước khi học",
  // enrollment_handler.go gửi `message: "LESSON_LOCKED"` (không phải "lesson locked" của service).
  lesson_locked: "Bài học đang bị khoá",
  // Phí sàn (backend #204): message của các lỗi này đã là câu tiếng Việt; mã máy chỉ để dịch nếu nơi nào chỉ có mã.
  partner_fee_expired:
    "Nội dung này đang tạm khoá vì đơn vị giảng dạy chưa gia hạn phí sàn. Bạn sẽ học tiếp được ngay khi đơn vị gia hạn.",
  platform_fee_expired: "Phí sàn đã hết hạn nên tài khoản tạm khoá. Vui lòng thanh toán phí sàn để tiếp tục.",
  "course must be completed before issuing a certificate": "Cần hoàn thành khoá học trước khi nhận chứng chỉ",
  "certificate already issued for this course": "Chứng chỉ của khoá học này đã được cấp",
  // Luồng coupon cũ (coupon_repository.go) không còn được gọi; order_service làm phẳng mọi lỗi
  // mã giảm giá thành "invalid coupon".
  "invalid coupon": "Mã giảm giá không hợp lệ",
  "voucher not found": "Mã voucher không tồn tại, vui lòng kiểm tra lại",
  "voucher is expired": "Voucher đã hết hạn",
  "voucher is inactive": "Voucher đang tạm ngưng",
  "voucher is not started yet": "Voucher chưa đến thời gian áp dụng",
  "voucher usage limit exceeded": "Voucher đã hết lượt sử dụng",
  "voucher usage limit per user exceeded": "Bạn đã dùng hết lượt của voucher này",
  "order does not meet minimum purchase requirement": "Đơn hàng chưa đạt giá trị tối thiểu để dùng mã",
  "order already cancelled": "Đơn hàng đã bị huỷ",
  "order already completed": "Đơn hàng đã hoàn tất",
  // admin_order_handler.go (hoàn tiền) đặt mã máy vào `error`.
  already_refunded: "Đơn hàng đã được hoàn tiền",
  invalid_status: "Trạng thái hiện tại không cho phép thao tác này",
  not_found: NOT_FOUND_MESSAGE,
  "no courses selected": "Bạn chưa chọn khoá học nào",
  "insufficient balance": "Số dư không đủ",
  // withdrawal_handler.go đặt mã máy vào `error` (message tiếng Anh không bao giờ tới đây).
  invalid_amount: "Số tiền phải lớn hơn 0",
  below_minimum: "Số tiền thấp hơn mức rút tối thiểu",
  bank_info_required: "Vui lòng cập nhật thông tin ngân hàng trước khi rút tiền",
  insufficient_balance: "Số tiền vượt quá số dư khả dụng",
  negative_balance: "Số dư đang âm, tạm thời chưa thể rút tiền",
  withdrawal_already_open: "Bạn đang có một yêu cầu rút tiền chờ xử lý",
  teacher_profile_required: "Bạn cần có hồ sơ giảng viên để rút tiền",
  withdrawal_not_found: "Không tìm thấy yêu cầu rút tiền",
  invalid_status_transition: "Yêu cầu đã được xử lý trước đó, vui lòng tải lại trang",
  "bank_name, bank_account_number, and bank_account_name are required":
    "Vui lòng nhập đủ tên ngân hàng, số tài khoản và tên chủ tài khoản",
  "teacher profile not found": "Bạn chưa có hồ sơ giảng viên",
  "payment already processed": "Giao dịch đã được xử lý",
  "you have already reported this content": "Bạn đã báo cáo nội dung này rồi",
  "category with this name already exists": "Tên danh mục đã tồn tại",
  "cannot delete category with children": "Không thể xoá danh mục đang có danh mục con",
  // user_organization_role_handler.go: gỡ vai trò đã bị gỡ (400).
  "organization role already inactive for this user": "Vai trò này đã được gỡ khỏi người dùng trước đó",
  "organization role assignment not found": "Không tìm thấy vai trò cần gỡ, có thể đã được gỡ trước đó",
  "organization with this name already exists": "Tên tổ chức đã tồn tại",
  "tag with this name already exists": "Tên tag đã tồn tại",
  "voucher code already exists": "Mã voucher đã tồn tại",
  "voucher name already exists": "Tên voucher đã tồn tại",
  "file type not allowed": "Định dạng tệp không được hỗ trợ",
  "file is required": "Vui lòng chọn tệp",
  "upload failed": "Tải tệp lên thất bại",
  "no fields to update": "Không có thông tin nào thay đổi",
  "class is full": "Lớp học đã đủ chỗ",
  "group is full": "Nhóm đã đủ thành viên",
  "session is full": "Buổi học đã đủ chỗ",
  "cannot create conversation with yourself": "Không thể tự nhắn tin cho chính mình",
  "max attempts reached": "Bạn đã dùng hết số lần làm bài",
  "quiz attempt already submitted": "Bài làm đã được nộp",
  "teacher profile already exists for this user": "Bạn đã có hồ sơ giảng viên",
  "this role cannot be self-assigned": "Vai trò này không thể tự đăng ký",
  "idempotency key already claimed by a concurrent request": "Yêu cầu đang được xử lý, vui lòng đợi",
  // Thêm nội dung bài học (QA 261008 T4): quiz_handler.go trả 400 khi thiếu tiêu đề.
  "title is required": "Vui lòng nhập tiêu đề",
};

// Mẫu tổng quát cho nhóm lỗi lặp lại hàng trăm biến thể ("x not found", "invalid x_id"...).
const PATTERN_MESSAGES: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/invalid OTP,\s*(\d+)\s*attempts?\s*remaining/i, (m) => `Mã OTP không đúng, còn ${m[1]} lần thử`],
  // auth_service.go:367 — khoá tạm vì sai mật khẩu nhiều lần (401, không có code).
  [
    /account temporarily locked.*try again in\s*(\d+)\s*minutes?/i,
    (m) => `Tài khoản tạm khoá do nhập sai nhiều lần, vui lòng thử lại sau ${m[1]} phút`,
  ],
  // quiz_question_validation.go (QA 261008 T3): "invalid question answers: <type> question must have
  // exactly 1 / at least 1 correct answer (got N)". Đặt TRƯỚC mẫu `^invalid ` để không bị nuốt.
  [
    /question must have (?:exactly|at least) 1 correct answer/i,
    () => "Mỗi câu hỏi trắc nghiệm cần có đáp án đúng trước khi lưu",
  ],
  // user_organization_role_service.go (gán vai trò tổ chức): các lý do nghiệp vụ người dùng cần đọc được.
  [/roles already assigned to user/i, () => "Người này đã giữ vai trò đó trong tổ chức"],
  [/role does not belong to this organization/i, () => "Vai trò này không thuộc tổ chức đang chọn"],
  [/role is not active/i, () => "Vai trò này đã ngừng hoạt động nên không thể gán"],
  [/please login again|session expired|invalid or expired refresh token/i, () => SESSION_EXPIRED_MESSAGE],
  [/^forbidden|not the (owner|teacher)|insufficient permissions|does not belong to you/i, () => FORBIDDEN_MESSAGE],
  [/not found/i, () => NOT_FOUND_MESSAGE],
  [/^invalid |uuid|format|expected rfc3339|expected yyyy/i, () => INVALID_INPUT_MESSAGE],
];

const STATUS_MESSAGES: Record<number, string> = {
  400: "Yêu cầu không hợp lệ, vui lòng kiểm tra lại thông tin",
  401: SESSION_EXPIRED_MESSAGE,
  403: FORBIDDEN_MESSAGE,
  404: NOT_FOUND_MESSAGE,
  409: CONFLICT_MESSAGE,
  413: "Tệp quá lớn",
  422: INVALID_INPUT_MESSAGE,
};


/**
 * Dịch thông tin lỗi thô (status/code/message backend) sang câu tiếng Việt.
 * `fallback` (nếu có) thay cho câu chung theo status: nơi gọi thường biết ngữ cảnh cụ thể hơn
 * ("Không thể tạo đơn hàng") so với "Dữ liệu gửi lên không hợp lệ".
 */
export function translateApiErrorMessage(
  status: number,
  code: string | undefined,
  message: string | undefined,
  fallback?: string,
  /** `message` của body khi `message` ở trên lấy từ field `error`: dùng nếu là tiếng Việt và câu kia không có bản dịch. */
  serverMessage?: string
): string {
  const byCode = code ? CODE_MESSAGES[code] : undefined;
  if (byCode && !GENERIC_CODES.has(code as string)) return byCode;

  const raw = (message ?? "").trim();
  if (raw) {
    const exact = EXACT_MESSAGES[raw.toLowerCase()];
    if (exact) return exact;
    // Backend đã trả tiếng Việt (vd. "coupon_code đã hết hạn") → giữ nguyên, đó là lý do thật.
    // Kiểm TRƯỚC mẫu: câu tiếng Việt chứa "not found"/"invalid" ở tên field không được bị đè.
    if (HAS_VIETNAMESE_DIACRITICS.test(raw)) return raw;
    // 401 của auth_middleware.go ("Invalid or expired token", "Invalid token type") là hết phiên.
    // Phải xét trước mẫu `^invalid `, nếu không người dùng thấy "Dữ liệu gửi lên không hợp lệ"
    // cùng lúc với toast "Phiên đăng nhập đã hết hạn" của bootstrap. Chỉ áp dụng cho 401: cùng
    // câu đó ở parent_invitation_handler.go là token LỜI MỜI, không phải phiên.
    if (status === 401 && /\btoken\b/i.test(raw)) return SESSION_EXPIRED_MESSAGE;
    for (const [pattern, toMessage] of PATTERN_MESSAGES) {
      const match = raw.match(pattern);
      if (match) return toMessage(match);
    }
  }

  // Câu ở `error` (tiếng Anh) không có bản dịch: backend đã viết câu tiếng Việt cho người dùng ở `message` thì hiện câu đó.
  const server = serverMessage?.trim();
  if (server && HAS_VIETNAMESE_DIACRITICS.test(server)) return server;

  if (byCode) return byCode;
  // Không khớp bảng: câu dự phòng của nơi gọi (biết ngữ cảnh, vd. "Không thể thêm học viên"), rồi
  // câu Việt chung theo status. KHÔNG in nguyên văn tiếng Anh: không phân biệt được lý do nghiệp
  // vụ với chuỗi kỹ thuật ("Unprocessable Entity", "context canceled", "value too long for type
  // character varying(255)"...) — chủ dự án chốt UI luôn tiếng Việt (re-review PR #33). Lỗi nghiệp
  // vụ người dùng cần biết phải có entry trong EXACT_MESSAGES.
  return fallback ?? STATUS_MESSAGES[status] ?? GENERIC_ERROR_MESSAGE;
}

/**
 * Khách (không có phiên) gặp 401 thì câu "phiên đã hết hạn" nói sai: họ chưa có phiên nào. Chỉ thay đúng câu
 * hết-hạn đó; mọi câu khác (vd. "Email hoặc mật khẩu không đúng" của form đăng nhập) và người dùng có phiên
 * (hết hạn thật) giữ nguyên. `hasSession` lấy từ store ở nơi gọi: lúc toast hiện, store của phiên vừa hết hạn
 * vẫn ở "authenticated" vì bootstrap xác thực lại bất đồng bộ.
 */
export function describeAuthFailure(message: string, hasSession: boolean): string {
  return !hasSession && message === SESSION_EXPIRED_MESSAGE ? LOGIN_REQUIRED_MESSAGE : message;
}

/** Câu tiếng Việt để hiển thị cho MỌI loại lỗi (toast, dòng lỗi dưới form, trang lỗi). */
/** Mã 403 khi gửi/sửa/xoá tin trong DM 1-1 mà một bên đã chặn bên kia. */
export const CONVERSATION_BLOCKED_CODE = "ERR_CONVERSATION_BLOCKED";
export const CONVERSATION_BLOCKED_MESSAGE = "Không thể gửi tin nhắn trong cuộc trò chuyện này";

export function isConversationBlockedError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === CONVERSATION_BLOCKED_CODE;
}

/** 45 -> "45 giây", 300 -> "5 phút", 90 -> "2 phút" (làm tròn lên để không hẹn sớm hơn thực tế). */
export function formatWaitDuration(seconds: number): string {
  if (seconds < 60) return `${Math.ceil(seconds)} giây`;
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} phút`;
  if (seconds < 86400) return `${Math.ceil(seconds / 3600)} giờ`;
  return `${Math.ceil(seconds / 86400)} ngày`;
}

export function getErrorMessage(error: unknown, fallback?: string): string {
  if (error instanceof NetworkError) return NETWORK_ERROR_MESSAGE;
  // RateLimitError tự dựng câu tiếng Việt kèm số giây (lib/errors.ts).
  if (error instanceof RateLimitError) return error.message;
  if (error instanceof ApiError) {
    // 5xx: api-client đã thay message bằng câu chung; không đọc thêm gì từ backend. Ngoại lệ: mã 503 mà message
    // là câu tiếng Việt viết cho người dùng (api-client giữ nguyên message cho đúng các mã đó).
    if (error.status >= 500 && !isUserFacingServerErrorCode(error.code)) return fallback ?? GENERIC_ERROR_MESSAGE;
    // Cooldown lời mời: nếu backend cho biết phải chờ bao lâu thì nói luôn, vẫn không lộ lý do (từ chối hay huỷ).
    const wait = (error as { retryAfter?: number }).retryAfter;
    if (error.code === "FRIEND_REQUEST_COOLDOWN" && typeof wait === "number" && wait > 0) {
      return `Bạn chưa thể gửi lời mời cho người này lúc này. Hãy thử lại sau ${formatWaitDuration(wait)}.`;
    }
    return translateApiErrorMessage(error.status, error.code, error.message, fallback, error.serverMessage);
  }
  if (error instanceof Error && HAS_VIETNAMESE_DIACRITICS.test(error.message)) return error.message;
  return fallback ?? GENERIC_ERROR_MESSAGE;
}
