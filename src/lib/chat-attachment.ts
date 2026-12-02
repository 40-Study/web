/**
 * Tệp đính kèm tin nhắn (backend API_DOCUMENTATION §20c): giới hạn phía client và câu lỗi tiếng Việt.
 *
 * - POST /attachments/upload (multipart `file`) → { data: { upload_id, file_name, mime_type, file_size, created_at } }
 * - POST /conversations/:id/messages { content?, attachments: [upload_id] } (tối đa 10 tệp mỗi tin)
 * - Tin trả `attachments[].file_url` là presigned GET hạn 15 phút (`url_expires_at`).
 */
import { ApiError } from "@/lib/errors";
import { BusinessApiError } from "@/services/business-request";

/** Fiber BodyLimit chặn body > 4 MiB bằng 413 (text thuần). */
export const MAX_CHAT_ATTACHMENT_BYTES = 4 * 1024 * 1024;
export const MAX_CHAT_ATTACHMENTS = 10;

/** Đuôi backend nhận (server còn kiểm magic bytes; đây chỉ lọc sớm cho hộp chọn tệp). */
export const CHAT_ATTACHMENT_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".pdf",
  ".docx",
  ".xlsx",
  ".pptx",
  ".zip",
  ".txt",
] as const;

export const CHAT_ATTACHMENT_ACCEPT = CHAT_ATTACHMENT_EXTENSIONS.join(",");

export function hasAllowedChatAttachmentExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return CHAT_ATTACHMENT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Lọc sớm một tệp trước khi tải lên; trả câu lỗi hoặc null nếu hợp lệ. */
export function validateChatAttachment(file: File): string | null {
  if (!hasAllowedChatAttachmentExtension(file.name)) return UNSUPPORTED_TYPE;
  if (file.size <= 0) return "Tệp rỗng, hãy chọn tệp khác.";
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) return TOO_LARGE;
  return null;
}

const TOO_LARGE = "Tệp vượt quá giới hạn 4 MB. Hãy nén hoặc chia nhỏ rồi gửi lại.";
const UNSUPPORTED_TYPE = "Loại tệp không được hỗ trợ. Chỉ nhận ảnh (PNG, JPG, GIF, WEBP), PDF, DOCX, XLSX, PPTX, ZIP, TXT.";

function waitHint(seconds?: number): string {
  if (!seconds || seconds <= 0) return "Vui lòng thử lại sau ít phút.";
  if (seconds < 60) return `Vui lòng thử lại sau ${seconds} giây.`;
  return `Vui lòng thử lại sau ${Math.ceil(seconds / 60)} phút.`;
}

/** Câu tiếng Việt cho lỗi tải tệp/gửi tin có tệp. Đọc theo status + `code` (không theo câu chữ backend). */
export function chatAttachmentErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 413) return TOO_LARGE;
    switch (error.code) {
      case "ATTACHMENT_RATE_LIMITED":
        return `Bạn tải tệp lên quá nhanh. ${waitHint(error instanceof BusinessApiError ? error.retryAfter : undefined)}`;
      case "ATTACHMENT_QUOTA_EXCEEDED": {
        const reason = error.responseBody?.reason;
        if (reason === "pending")
          return "Bạn có quá nhiều tệp đã tải lên nhưng chưa gửi. Hãy gửi hoặc gỡ bớt tệp rồi thử lại.";
        return "Bạn đã dùng hết dung lượng tải tệp trong 24 giờ qua. Vui lòng thử lại sau.";
      }
      case "ATTACHMENT_TYPE_NOT_ALLOWED":
        return UNSUPPORTED_TYPE;
      case "ATTACHMENT_TOO_LARGE":
        return TOO_LARGE;
      case "ATTACHMENT_FILE_REQUIRED":
        return "Chưa chọn tệp hoặc tệp rỗng.";
      case "ATTACHMENT_NOT_FOUND":
        return "Tệp đính kèm đã hết hạn (quá 24 giờ chưa gửi). Hãy gỡ và tải lại tệp.";
      case "ATTACHMENT_ALREADY_USED":
        return "Tệp này đã được gửi trong một tin khác. Hãy gỡ và tải lại tệp.";
      case "TOO_MANY_ATTACHMENTS":
        return `Mỗi tin nhắn đính kèm tối đa ${MAX_CHAT_ATTACHMENTS} tệp.`;
      case "ATTACHMENTS_UNAVAILABLE":
        return "Hệ thống tạm thời chưa nhận tệp đính kèm. Vui lòng thử lại sau.";
    }
    if (error.status === 429) return `Bạn thao tác quá nhanh. ${waitHint(error instanceof BusinessApiError ? error.retryAfter : undefined)}`;
  }
  return "Không tải được tệp, vui lòng thử lại.";
}

/** Có phải lỗi gửi tin do tệp đính kèm (để hiện câu riêng thay vì "Không thể gửi tin nhắn")? */
export function isChatAttachmentError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 413 || error.code.startsWith("ATTACHMENT") || error.code === "TOO_MANY_ATTACHMENTS")
  );
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
}

/** Signed URL đã (hoặc sắp, trong 10 giây) hết hạn chưa. Không có `url_expires_at` thì coi như còn hạn. */
export function isSignedUrlExpired(expiresAt: string | undefined, now: number = Date.now()): boolean {
  if (!expiresAt) return false;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && t - 10_000 <= now;
}
