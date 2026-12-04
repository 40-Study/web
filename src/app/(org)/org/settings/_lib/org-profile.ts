/**
 * Hồ sơ tổ chức (GD0 W0d, API_DOCUMENTATION §3b): danh sách múi giờ, kiểm tra form (khớp validate của backend:
 * name 2–100 ký tự, description ≤ 500, timezone IANA ≤ 50) và câu lỗi tiếng Việt.
 */
import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";

export const DEFAULT_ORG_TIMEZONE = "Asia/Ho_Chi_Minh";
export const ORG_NAME_MIN = 2;
export const ORG_NAME_MAX = 100;
export const ORG_DESCRIPTION_MAX = 500;

/** Múi giờ IANA thường dùng; tổ chức đang dùng múi khác vẫn hiện (thêm vào đầu danh sách ở form). */
export const COMMON_TIMEZONES: { value: string; label: string }[] = [
  { value: "Asia/Ho_Chi_Minh", label: "Việt Nam (GMT+7)" },
  { value: "Asia/Bangkok", label: "Bangkok (GMT+7)" },
  { value: "Asia/Jakarta", label: "Jakarta (GMT+7)" },
  { value: "Asia/Singapore", label: "Singapore (GMT+8)" },
  { value: "Asia/Kuala_Lumpur", label: "Kuala Lumpur (GMT+8)" },
  { value: "Asia/Manila", label: "Manila (GMT+8)" },
  { value: "Asia/Shanghai", label: "Bắc Kinh, Thượng Hải (GMT+8)" },
  { value: "Asia/Hong_Kong", label: "Hồng Kông (GMT+8)" },
  { value: "Asia/Taipei", label: "Đài Bắc (GMT+8)" },
  { value: "Asia/Seoul", label: "Seoul (GMT+9)" },
  { value: "Asia/Tokyo", label: "Tokyo (GMT+9)" },
  { value: "Australia/Sydney", label: "Sydney (GMT+10/+11)" },
  { value: "Asia/Kolkata", label: "Ấn Độ (GMT+5:30)" },
  { value: "Asia/Dubai", label: "Dubai (GMT+4)" },
  { value: "Europe/London", label: "London (GMT+0/+1)" },
  { value: "Europe/Paris", label: "Paris, Berlin (GMT+1/+2)" },
  { value: "America/New_York", label: "New York (GMT-5/-4)" },
  { value: "America/Chicago", label: "Chicago (GMT-6/-5)" },
  { value: "America/Los_Angeles", label: "Los Angeles (GMT-8/-7)" },
  { value: "UTC", label: "Giờ quốc tế UTC" },
];

export function timezoneLabel(value: string | undefined): string {
  const tz = value || DEFAULT_ORG_TIMEZONE;
  return COMMON_TIMEZONES.find((z) => z.value === tz)?.label ?? tz;
}

export interface OrgProfileForm {
  name: string;
  description: string;
  timezone: string;
}

export type OrgProfileErrors = Partial<Record<"name" | "description", string>>;

export function validateOrgProfile(form: OrgProfileForm): OrgProfileErrors {
  const errors: OrgProfileErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Hãy nhập tên tổ chức.";
  else if (name.length < ORG_NAME_MIN || name.length > ORG_NAME_MAX)
    errors.name = `Tên tổ chức cần từ ${ORG_NAME_MIN} đến ${ORG_NAME_MAX} ký tự.`;
  if (form.description.trim().length > ORG_DESCRIPTION_MAX)
    errors.description = `Mô tả tối đa ${ORG_DESCRIPTION_MAX} ký tự.`;
  return errors;
}

export function describeOrgProfileError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400 && error.code === "ERR_VALIDATION")
      return "Thông tin chưa hợp lệ. Hãy kiểm tra tên (2–100 ký tự), mô tả (tối đa 500 ký tự) và múi giờ.";
    if (error.code === "PLATFORM_FEE_EXPIRED")
      return "Tổ chức đã hết hạn phí sàn. Hãy gia hạn phí sàn rồi thử lại.";
    if (error.status === 403)
      return "Bạn không có quyền sửa hồ sơ của tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức.";
    if (error.status === 404) return "Không tìm thấy tổ chức. Có thể tổ chức đã bị xoá.";
  }
  return getErrorMessage(error, "Chưa lưu được hồ sơ tổ chức. Hãy thử lại.");
}
