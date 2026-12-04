"use client";

/**
 * Tài liệu đính kèm trong trình soạn bài của GV (G29 phía GV): upload (multipart `file`) và xoá.
 *
 * Kiểm cỡ + đuôi tệp ở client TRƯỚC khi gửi: backend chặn > 4 MiB bằng 413 dạng text (Fiber), gửi
 * 4 MB lên chỉ để nhận lỗi là phí băng thông. Server vẫn là nơi kiểm thật (magic bytes).
 */

import { useRef, useState } from "react";
import { Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  MAX_ATTACHMENT_BYTES,
  attachmentErrorMessage,
  hasAllowedAttachmentExtension,
} from "@/services/lesson-attachment.service";
import {
  useDeleteLessonAttachment,
  useLessonAttachments,
  useUploadLessonAttachment,
} from "@/hooks/queries/use-lesson-attachments";
import { formatAttachmentSize } from "@/components/player/lesson-attachment-format";

/** Lỗi kiểm tra ở client, `null` = hợp lệ. Tách hàm để test không cần DOM. */
export function validateAttachmentFile(file: File): string | null {
  if (file.size === 0) return "Tệp rỗng, hãy chọn tệp khác.";
  if (file.size > MAX_ATTACHMENT_BYTES)
    return `Tệp "${file.name}" (${formatAttachmentSize(file.size)}) vượt quá giới hạn 4 MB.`;
  if (!hasAllowedAttachmentExtension(file.name))
    return "Loại tệp không được hỗ trợ. Chỉ nhận PDF, DOCX, XLSX, PPTX, ZIP, TXT, PNG, JPG.";
  return null;
}

export function LessonAttachmentsManager({ lessonId, readOnly }: { lessonId: string; readOnly: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const { data: items = [], isLoading, isError, refetch } = useLessonAttachments(lessonId);
  const upload = useUploadLessonAttachment(lessonId);
  const remove = useDeleteLessonAttachment(lessonId);

  const handleFile = (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = "";
    if (!file) return;
    const invalid = validateAttachmentFile(file);
    setFileError(invalid);
    if (invalid) return;
    upload.mutate(file, { onError: (error) => setFileError(attachmentErrorMessage(error)) });
  };

  const handleDelete = (id: string, name: string) => {
    if (!window.confirm(`Xoá tài liệu "${name}"? Học viên sẽ không tải được nữa.`)) return;
    setPendingDeleteId(id);
    remove.mutate(id, { onSettled: () => setPendingDeleteId(null) });
  };

  return (
    <section className="space-y-4" aria-labelledby="lesson-attachments-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="lesson-attachments-heading" className="text-base font-semibold text-foreground">
            Tài liệu đính kèm
          </h2>
          <p className="text-sm text-muted-foreground">
            PDF, DOCX, XLSX, PPTX, ZIP, TXT, PNG, JPG · tối đa 4 MB mỗi tệp
          </p>
        </div>
        {!readOnly && (
          <>
            {/* eslint-disable-next-line react/forbid-elements -- ô chọn tệp ẩn, được nút Tải tài liệu lên mở */}
            <input
              ref={inputRef}
              type="file"
              className="sr-only"
              accept={ALLOWED_ATTACHMENT_EXTENSIONS.join(",")}
              aria-label="Chọn tệp tài liệu"
              data-testid="attachment-file-input"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <Button type="button" variant="outline" disabled={upload.isPending} onClick={() => inputRef.current?.click()}>
              {upload.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              {upload.isPending ? "Đang tải lên..." : "Tải tài liệu lên"}
            </Button>
          </>
        )}
      </div>

      {fileError && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {fileError}
        </p>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải danh sách tài liệu...
        </div>
      ) : isError ? (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          Không tải được danh sách tài liệu.
          <Button type="button" variant="link" className="h-auto p-0" onClick={() => refetch()}>
            Thử lại
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Bài học chưa có tài liệu đính kèm.</p>
      ) : (
        <ul className="divide-y rounded-lg border dark:divide-gray-800 dark:border-gray-800">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 p-3">
              <FileText className="h-5 w-5 shrink-0 text-primary-500" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{item.file_name}</p>
                <p className="text-xs text-muted-foreground">{formatAttachmentSize(item.file_size)}</p>
              </div>
              <Button variant="ghost" size="icon" asChild>
                <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Tải ${item.file_name}`}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={pendingDeleteId === item.id}
                  onClick={() => handleDelete(item.id, item.file_name)}
                  aria-label={`Xoá ${item.file_name}`}
                  className="text-red-600 hover:text-red-700 dark:text-red-400"
                >
                  {pendingDeleteId === item.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
