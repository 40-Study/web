/**
 * Câu lỗi và nhãn dùng chung cho chi nhánh / phòng học của tổ chức (GD1 W1d; backend GD1 B1d, API_DOCUMENTATION.md §3d).
 * Đọc theo `code`, không hiện message tiếng Anh của máy chủ.
 */
import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";
import type { OrgPlaceStatus, OrgRoom } from "@/services/org-branch.service";

export const ORG_PLACE_FEE_LOCKED_MESSAGE =
  "Tổ chức đang quá hạn phí sàn nên chỉ xem được chi nhánh và phòng học. Thêm, sửa, xoá sẽ mở lại sau khi gia hạn phí sàn.";

export const ORG_PLACE_STATUS_LABEL: Record<OrgPlaceStatus, string> = {
  active: "Đang hoạt động",
  inactive: "Ngưng hoạt động",
};

const PLACE_ERROR_MESSAGES: Record<string, string> = {
  ERR_BRANCH_NAME_TAKEN: "Tổ chức đã có chi nhánh trùng tên này. Hãy đặt tên khác.",
  ERR_ROOM_NAME_TAKEN: "Chi nhánh này đã có phòng trùng tên. Hãy đặt tên khác.",
  ERR_BRANCH_HAS_ROOMS: "Chi nhánh còn phòng học nên chưa xoá được. Hãy xoá hoặc chuyển các phòng sang chi nhánh khác trước.",
  ERR_ROOM_IN_USE:
    "Phòng đang được dùng (là phòng mặc định của một lớp, hoặc có buổi học từ hôm nay trở đi) nên chưa xoá được. Bạn có thể chuyển phòng sang Ngưng hoạt động.",
  ERR_BRANCH_INVALID: "Chi nhánh đã chọn không còn tồn tại. Hãy tải lại trang và chọn chi nhánh khác.",
  ERR_BRANCH_NOT_FOUND: "Không tìm thấy chi nhánh này. Có thể chi nhánh vừa bị xoá, danh sách đã được làm mới.",
  ERR_ROOM_NOT_FOUND: "Không tìm thấy phòng học này. Có thể phòng vừa bị xoá, danh sách đã được làm mới.",
  ERR_NAME_REQUIRED: "Hãy nhập tên.",
  ERR_VALIDATION: "Thông tin chưa hợp lệ. Hãy kiểm tra tên (tối đa 255 ký tự), địa chỉ (tối đa 500 ký tự) và sức chứa.",
  PLATFORM_FEE_EXPIRED: ORG_PLACE_FEE_LOCKED_MESSAGE,
  ERR_FORBIDDEN: "Vai trò hiện tại không có quyền quản lý chi nhánh và phòng học của tổ chức này.",
};

/** Lỗi ở ô nào của hộp (để đặt câu lỗi ngay dưới ô). */
export type PlaceErrorField = "name" | "branch";

export function describePlaceError(
  error: unknown,
  fallback = "Không thực hiện được thao tác. Vui lòng thử lại."
): { field?: PlaceErrorField; message: string } {
  if (error instanceof ApiError) {
    const message = PLACE_ERROR_MESSAGES[error.code];
    if (message) {
      const field: PlaceErrorField | undefined =
        error.code === "ERR_BRANCH_NAME_TAKEN" || error.code === "ERR_ROOM_NAME_TAKEN" || error.code === "ERR_NAME_REQUIRED"
          ? "name"
          : error.code === "ERR_BRANCH_INVALID"
            ? "branch"
            : undefined;
      return { field, message };
    }
    if (error.status === 403) return { message: PLACE_ERROR_MESSAGES.ERR_FORBIDDEN };
  }
  return { message: getErrorMessage(error, fallback) };
}

/** Lỗi khiến dữ liệu trên trang đã cũ (bản ghi bị xoá ở nơi khác): đóng hộp và làm mới. */
export function isPlaceGoneError(error: unknown): boolean {
  return error instanceof ApiError && (error.code === "ERR_BRANCH_NOT_FOUND" || error.code === "ERR_ROOM_NOT_FOUND");
}

export function isFeeExpiredError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED";
}

/** "Phòng 101 · 30 chỗ" */
export function roomLabel(room: Pick<OrgRoom, "name" | "capacity">): string {
  return room.capacity ? `${room.name} · ${room.capacity} chỗ` : room.name;
}

// ─── Gắn phòng vào lớp / buổi ───────────────────────────────────────────────────

export interface RoomBusyInfo {
  roomId: string;
  conflictSessionId: string;
}

/** 409 ERR_ROOM_BUSY `{room_id, conflict_session_id}`; null nếu không phải lỗi này. */
export function roomBusyFromError(error: unknown): RoomBusyInfo | null {
  if (!(error instanceof ApiError) || error.code !== "ERR_ROOM_BUSY") return null;
  const body = error.responseBody ?? {};
  return {
    roomId: typeof body.room_id === "string" ? body.room_id : "",
    conflictSessionId: typeof body.conflict_session_id === "string" ? body.conflict_session_id : "",
  };
}

export const ROOM_BUSY_MESSAGE = "Phòng đã có buổi học của lớp khác trùng giờ. Hãy chọn phòng hoặc giờ khác.";

const ROOM_ASSIGN_ERROR_MESSAGES: Record<string, string> = {
  ERR_ROOM_BUSY: ROOM_BUSY_MESSAGE,
  ERR_ROOM_INVALID: "Phòng đã chọn không dùng được (đã xoá, ngưng hoạt động hoặc chi nhánh ngưng hoạt động). Hãy chọn phòng khác.",
  ERR_ROOM_ORG_CLASS_ONLY: "Chỉ lớp của tổ chức mới gắn được phòng học.",
};

/** Câu lỗi gắn phòng (lớp / buổi), hoặc null nếu lỗi không liên quan tới phòng. */
export function describeRoomAssignError(error: unknown): string | null {
  return error instanceof ApiError ? (ROOM_ASSIGN_ERROR_MESSAGES[error.code] ?? null) : null;
}

/** Mã ngắn của buổi để người dùng đối chiếu (8 ký tự đầu của id). */
export function shortSessionRef(id: string): string {
  return id.slice(0, 8);
}
