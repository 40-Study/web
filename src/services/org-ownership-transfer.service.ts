/**
 * Chuyển quyền sở hữu tổ chức (GD0 B0d, API_DOCUMENTATION §3c). Mọi lời gọi qua businessRequest để giữ `code` của
 * 400/403/404/409/429 (TRANSFER_NOT_FOUND, ORG_OWNER_ONLY, ERR_INVALID_OTP, ...): interceptor chung đổi 404 thành
 * NotFoundError và làm rơi mất code.
 */
import { businessRequest, businessRequestRaw } from "@/services/business-request";

/** Sau khi chuyển, người chuyển giữ vai Quản trị tổ chức hay rời hẳn vai quản trị. */
export type OwnershipTransferKeepAs = "ORG_ADMIN" | "none";

export interface OwnershipTransferUser {
  id: string;
  user_name: string;
  full_name?: string;
}

/** Yêu cầu đang chờ; không bao giờ chứa OTP hay email. */
export interface OwnershipTransfer {
  organization_id: string;
  from: OwnershipTransferUser;
  to: OwnershipTransferUser;
  keep_as: OwnershipTransferKeepAs;
  expires_at: string;
}

export interface RequestOwnershipTransferDTO {
  target_user_id: string;
  keep_as: OwnershipTransferKeepAs;
  /** Mật khẩu của người chuyển (tối đa 128 ký tự); bắt buộc khi tài khoản có mật khẩu (has_password ở /auth/me). */
  password?: string;
  /** Tài khoản không có mật khẩu (OAuth): mã 6 chữ số gửi tới email NGƯỜI CHUYỂN ở bước 1 (202 INITIATOR_OTP_SENT). */
  initiator_otp?: string;
}

export const INITIATOR_OTP_SENT_CODE = "INITIATOR_OTP_SENT";

/**
 * Kết quả POST: `created` (201, yêu cầu đã tạo, OTP gửi tới người nhận) hoặc `otp-sent` (202, tài khoản OAuth chưa gửi
 * `initiator_otp`: chưa tạo gì, mã đã gửi tới email người chuyển; gửi lại POST cùng người nhận + keep_as kèm mã).
 */
export type RequestOwnershipTransferResult =
  | { kind: "created"; transfer?: OwnershipTransfer }
  | { kind: "otp-sent"; message: string };

const base = (orgId: string) => `/organizations/${encodeURIComponent(orgId)}/ownership-transfer`;

export const orgOwnershipTransferService = {
  /** GET — chủ tổ chức hoặc chính người nhận; không có yêu cầu: 404 TRANSFER_NOT_FOUND. */
  get: (orgId: string) => businessRequest<OwnershipTransfer>({ method: "GET", url: base(orgId) }),

  /**
   * POST — chủ tổ chức tạo (hoặc ghi đè) yêu cầu; OTP gửi tới email người nhận. Đọc body thô: 202 INITIATOR_OTP_SENT
   * không có envelope `data`.
   */
  request: async (
    orgId: string,
    data: RequestOwnershipTransferDTO
  ): Promise<RequestOwnershipTransferResult> => {
    const body = await businessRequestRaw<{
      code?: string;
      message?: string;
      data?: OwnershipTransfer;
    }>({
      method: "POST",
      url: base(orgId),
      data,
    });
    if (body?.code === INITIATOR_OTP_SENT_CODE) {
      return { kind: "otp-sent", message: body?.message ?? "" };
    }
    return { kind: "created", transfer: body?.data };
  },

  /**
   * DELETE — chủ tổ chức huỷ (`declined: false`) hoặc người nhận từ chối (`declined: true`). Body không có envelope
   * `data`: `{message, declined}`. Không phải hai bên: 403 ORG_OWNER_ONLY; không có yêu cầu: 404 TRANSFER_NOT_FOUND.
   */
  cancel: (orgId: string) =>
    businessRequestRaw<{ message: string; declined: boolean }>({
      method: "DELETE",
      url: base(orgId),
    }),

  /** POST /accept — người nhận xác nhận bằng mã 6 chữ số. */
  accept: (orgId: string, otp: string) =>
    businessRequest<OwnershipTransfer>({
      method: "POST",
      url: `${base(orgId)}/accept`,
      data: { otp },
    }),
};
