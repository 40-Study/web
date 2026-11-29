/**
 * Tài liệu đính kèm bài học (backend API_DOCUMENTATION §4.4b).
 *
 * - GET    /lessons/:lessonId/attachments                 → { data: { items: LessonAttachment[] } }
 * - POST   /lessons/:lessonId/attachments (multipart `file`) → { data: LessonAttachment }
 * - DELETE /lessons/:lessonId/attachments/:attachmentId    → { message }
 *
 * `url` là presigned GET hạn 15 phút (`url_expires_at`, UTC): KHÔNG lưu lâu, hết hạn thì gọi lại GET.
 */

import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

export interface LessonAttachment {
  id: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  url: string;
  url_expires_at: string;
  created_at: string;
}

/** Backend chặn body > 4 MiB bằng 413 (Fiber BodyLimit trả text, không phải JSON). */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

/** Đuôi file backend nhận (kiểm cả magic bytes ở server — đây chỉ là lọc sớm cho hộp chọn file). */
export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".xlsx",
  ".pptx",
  ".zip",
  ".txt",
  ".png",
  ".jpg",
  ".jpeg",
] as const;

export function hasAllowedAttachmentExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ALLOWED_ATTACHMENT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/**
 * Câu tiếng Việt cho lỗi upload/xoá. Đọc theo status + `code` (không theo câu chữ backend):
 * 413 có thể là text thuần từ Fiber nên `code` không tin được — status đủ để biết là quá cỡ.
 */
export function attachmentErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 413) return "Tệp vượt quá giới hạn 4 MB. Hãy nén hoặc chia nhỏ rồi tải lại.";
    if (error.code === "ATTACHMENT_TYPE_NOT_ALLOWED")
      return "Loại tệp không được hỗ trợ. Chỉ nhận PDF, DOCX, XLSX, PPTX, ZIP, TXT, PNG, JPG.";
    if (error.code === "ATTACHMENT_FILE_REQUIRED") return "Chưa chọn tệp hoặc tệp rỗng.";
    if (error.status === 409) return "Khoá học đang chờ duyệt nên chưa sửa được tài liệu.";
    if (error.status === 403) return "Bạn không có quyền sửa tài liệu của bài học này.";
    if (error.status === 404) return "Không tìm thấy bài học hoặc tài liệu.";
  }
  return "Có lỗi xảy ra, vui lòng thử lại.";
}

export const lessonAttachmentService = {
  list: (lessonId: string) =>
    api
      .get<{ data: { items: LessonAttachment[] | null } }>(`/lessons/${lessonId}/attachments`)
      .then((r) => r.data.data?.items ?? []),

  upload: (lessonId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return api
      .post<{ data: LessonAttachment }>(`/lessons/${lessonId}/attachments`, form, {
        // Upload 4 MB qua mạng chậm vượt timeout mặc định 15s của client.
        timeout: 60_000,
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data);
  },

  remove: (lessonId: string, attachmentId: string) =>
    api.delete(`/lessons/${lessonId}/attachments/${attachmentId}`).then(() => undefined),
};
