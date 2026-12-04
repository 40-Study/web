"use client";

import { useRef } from "react";
import { Download, FileText } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { formatFileSize, isSignedUrlExpired } from "@/lib/chat-attachment";
import type { MessageAttachment } from "@/services/conversation.service";

/**
 * Tệp đính kèm trong một tin: ảnh hiện thu nhỏ, tệp khác là chip có tên + dung lượng; bấm để mở/tải qua signed URL
 * (hạn 15 phút). URL đã hết hạn thì không mở link chết mà gọi `onExpired` để tải lại tin (server ký URL mới).
 * Ảnh tải lỗi (vd thu nhỏ lazy hiện ra sau khi URL hết hạn) cũng gọi `onExpired`, tối đa MỘT lần cho mỗi tệp để ký lại
 * mãi lỗi không thành vòng lặp tải lại.
 */
export function MessageAttachments({
  attachments,
  isOwn,
  onExpired,
}: {
  attachments: MessageAttachment[];
  isOwn: boolean;
  onExpired?: () => void;
}) {
  const retried = useRef(new Set<string>());
  if (attachments.length === 0) return null;

  const retryImage = (id: string) => {
    if (retried.current.has(id)) return;
    retried.current.add(id);
    onExpired?.();
  };

  const guard = (a: MessageAttachment) => (e: React.MouseEvent) => {
    if (!isSignedUrlExpired(a.url_expires_at)) return;
    e.preventDefault();
    toast.info("Liên kết tải tệp đã hết hạn, đang làm mới. Bấm lại sau giây lát.");
    onExpired?.();
  };

  return (
    <div className={cn("flex flex-col gap-1.5", isOwn ? "items-end" : "items-start")}>
      {attachments.map((a) => {
        if (!a.file_url) {
          return (
            <Button
              key={a.id}
              type="button"
              variant="outline"
              onClick={onExpired}
              className="h-auto whitespace-normal px-3 py-2 text-xs font-normal text-muted-foreground"
            >
              {a.file_name}: chưa lấy được liên kết tải, bấm để thử lại
            </Button>
          );
        }
        const isImage = a.mime_type?.startsWith("image/");
        if (isImage) {
          return (
            <a
              key={a.id}
              href={a.file_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={guard(a)}
              aria-label={`Mở ảnh ${a.file_name}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- presigned URL MinIO, host tuỳ môi trường */}
              <img
                src={a.thumbnail_url || a.file_url}
                alt={a.file_name}
                loading="lazy"
                onError={() => retryImage(a.id)}
                className="max-h-48 max-w-full rounded-lg border object-cover"
              />
            </a>
          );
        }
        return (
          <Button
            key={a.id}
            asChild
            variant="outline"
            className="h-auto max-w-full justify-start gap-2 whitespace-normal bg-background px-3 py-2 text-left text-xs font-normal hover:bg-muted"
          >
          <a
            href={a.file_url}
            target="_blank"
            rel="noopener noreferrer"
            download={a.file_name}
            onClick={guard(a)}
            aria-label={`Tải ${a.file_name}`}
          >
            <FileText className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{a.file_name}</span>
              {a.file_size ? <span className="text-muted-foreground">{formatFileSize(a.file_size)}</span> : null}
            </span>
            <Download className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </a>
          </Button>
        );
      })}
    </div>
  );
}
