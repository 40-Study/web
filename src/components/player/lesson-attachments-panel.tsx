"use client";

/**
 * Tab "Tài liệu học tập" của bài học (G29): danh sách tài liệu GV đính kèm, tải qua URL ký có hạn.
 *
 * Bấm tải khi URL đã (gần) hết hạn: không mở link chết mà refetch danh sách rồi mở URL mới của
 * đúng tài liệu đó. Bài khoá/không thấy (403/404) thì nói rõ thay vì "chưa có tài liệu".
 */

import { Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/errors";
import {
  isAttachmentUrlExpired,
  useLessonAttachments,
} from "@/hooks/queries/use-lesson-attachments";
import type { LessonAttachment } from "@/services/lesson-attachment.service";
import { attachmentKindLabel, formatAttachmentSize } from "./lesson-attachment-format";

export function LessonAttachmentsPanel({ lessonId }: { lessonId: string }) {
  const { data: items = [], isLoading, isError, error, refetch } = useLessonAttachments(lessonId);

  const handleDownload = async (event: React.MouseEvent<HTMLAnchorElement>, item: LessonAttachment) => {
    if (!isAttachmentUrlExpired(item)) return;
    event.preventDefault();
    const { data: fresh } = await refetch();
    const next = fresh?.find((a) => a.id === item.id);
    if (!next) {
      toast.error("Tài liệu này không còn nữa.");
      return;
    }
    // Mở sau `await` có thể bị chặn popup; khi đó người học bấm lại là được vì URL đã mới.
    const opened = window.open(next.url, "_blank", "noopener,noreferrer");
    if (!opened) toast.info("Đã làm mới liên kết tải, hãy bấm lại để tải tài liệu.");
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground dark:text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Đang tải tài liệu...
      </div>
    );
  }

  if (isError) {
    const status = error instanceof ApiError ? error.status : undefined;
    return (
      <div className="space-y-2 text-sm">
        <p className="text-muted-foreground dark:text-gray-300">
          {status === 403
            ? "Bài học đang khoá nên chưa xem được tài liệu."
            : status === 404
              ? "Không tìm thấy tài liệu của bài học này."
              : "Không tải được tài liệu."}
        </p>
        {status !== 403 && status !== 404 && (
          <Button
            type="button"
            variant="link"
            onClick={() => refetch()}
            className="h-auto p-0 text-sm font-medium"
          >
            Thử lại
          </Button>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground dark:text-gray-400">Chưa có tài liệu học tập.</p>;
  }

  return (
    <ul className="space-y-3" aria-label="Tài liệu học tập">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => void handleDownload(event, item)}
            className="group flex items-center gap-3 rounded-lg border border-border p-3 transition-colors hover:border-primary-300 hover:bg-primary-50 dark:border-gray-700 dark:hover:border-primary-500 dark:hover:bg-primary-950/40"
          >
            <FileText className="h-5 w-5 shrink-0 text-primary-500" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground dark:text-gray-100">{item.file_name}</p>
              <p className="text-xs text-muted-foreground dark:text-gray-400">
                {attachmentKindLabel(item.file_name)} · {formatAttachmentSize(item.file_size)}
              </p>
            </div>
            <Download
              className="h-4 w-4 shrink-0 text-gray-400 group-hover:text-primary-500"
              aria-label={`Tải ${item.file_name}`}
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
