/**
 * React Query cho tài liệu đính kèm bài học (§4.4b).
 *
 * URL tải là presigned 15 phút: query tự refetch TRƯỚC khi URL sớm nhất hết hạn
 * (`attachmentsRefetchDelayMs`), nên danh sách đang mở lâu vẫn tải được.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  attachmentErrorMessage,
  lessonAttachmentService,
  type LessonAttachment,
} from "@/services/lesson-attachment.service";

export const lessonAttachmentKeys = {
  all: ["lesson-attachments"] as const,
  list: (lessonId: string) => [...lessonAttachmentKeys.all, lessonId] as const,
};

/** Làm mới sớm hơn hạn URL một khoảng để click ngay trước khi hết hạn vẫn tải được. */
const URL_REFRESH_MARGIN_MS = 60_000;
/** Sàn để một URL hạn quá ngắn (lệch giờ máy) không biến thành vòng refetch liên tục. */
const MIN_REFETCH_DELAY_MS = 30_000;
/**
 * Trần: URL hạn 15 phút nên 14 phút là đủ. Quan trọng hơn: delay > 2^31-1 ms (hạn rất xa / giờ máy
 * sai) làm setTimeout bắn NGAY → refetch liên tục. Test đã bắt được vòng lặp này.
 */
const MAX_REFETCH_DELAY_MS = 14 * 60_000;

/** URL coi như hết hạn khi còn dưới margin — gọi lại GET thay vì mở link chết. */
export function isAttachmentUrlExpired(attachment: LessonAttachment, nowMs = Date.now()): boolean {
  const expiresAt = Date.parse(attachment.url_expires_at);
  if (!Number.isFinite(expiresAt)) return false;
  return expiresAt - nowMs <= URL_REFRESH_MARGIN_MS / 2;
}

/** Bao lâu nữa phải refetch: theo URL hết hạn sớm nhất; `false` khi không có tài liệu. */
export function attachmentsRefetchDelayMs(
  items: LessonAttachment[] | undefined,
  nowMs = Date.now()
): number | false {
  const expiries = (items ?? [])
    .map((a) => Date.parse(a.url_expires_at))
    .filter((t) => Number.isFinite(t));
  if (expiries.length === 0) return false;
  const untilEarliest = Math.min(...expiries) - nowMs - URL_REFRESH_MARGIN_MS;
  return Math.min(MAX_REFETCH_DELAY_MS, Math.max(MIN_REFETCH_DELAY_MS, untilEarliest));
}

export function useLessonAttachments(lessonId: string) {
  return useQuery({
    queryKey: lessonAttachmentKeys.list(lessonId),
    queryFn: () => lessonAttachmentService.list(lessonId),
    enabled: !!lessonId,
    staleTime: 60_000,
    refetchInterval: (query) => attachmentsRefetchDelayMs(query.state.data),
  });
}

export function useUploadLessonAttachment(lessonId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => lessonAttachmentService.upload(lessonId, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: lessonAttachmentKeys.list(lessonId) });
      toast.success("Đã tải tài liệu lên");
    },
    // Không toast lỗi ở đây: trình soạn hiện lỗi ngay dưới nút upload (413/loại tệp cần đọc kỹ).
  });
}

export function useDeleteLessonAttachment(lessonId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (attachmentId: string) => lessonAttachmentService.remove(lessonId, attachmentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: lessonAttachmentKeys.list(lessonId) });
      toast.success("Đã xoá tài liệu");
    },
    onError: (error) => toast.error(attachmentErrorMessage(error)),
  });
}
