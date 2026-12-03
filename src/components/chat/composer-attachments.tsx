"use client";

import { FileText, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { formatFileSize } from "@/lib/chat-attachment";
import type { PendingAttachment } from "./use-chat-attachment-uploads";

/** Danh sách tệp đang đính kèm trong ô soạn: ảnh xem trước hoặc chip tệp, thanh tiến độ, nút gỡ. */
export function ComposerAttachments({
  items,
  onRemove,
}: {
  items: PendingAttachment[];
  onRemove: (localId: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Tệp đính kèm" className="flex flex-wrap gap-2 border-t px-3 pt-3">
      {items.map((it) => (
        <li
          key={it.localId}
          className={cn(
            "relative flex w-48 items-center gap-2 rounded-lg border bg-muted/40 p-2 text-xs",
            it.status === "error" && "border-destructive/60"
          )}
        >
          {it.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- object URL của tệp người dùng vừa chọn
            <img src={it.previewUrl} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
          ) : (
            <FileText className="h-8 w-8 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="truncate font-medium" title={it.file.name}>
              {it.file.name}
            </p>
            {it.status === "uploading" && (
              <div
                role="progressbar"
                aria-label={`Đang tải ${it.file.name}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={it.progress}
                className="h-1 overflow-hidden rounded bg-muted"
              >
                <div className="h-full bg-primary transition-all" style={{ width: `${it.progress}%` }} />
              </div>
            )}
            {it.status === "done" && <p className="text-muted-foreground">{formatFileSize(it.file.size)}</p>}
            {it.status === "error" && (
              <p role="alert" className="line-clamp-3 text-destructive">
                {it.error}
              </p>
            )}
          </div>
          {it.status === "uploading" && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => onRemove(it.localId)}
            aria-label={`Gỡ ${it.file.name}`}
            className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-background p-0 shadow-sm hover:bg-muted"
          >
            <X className="h-3 w-3" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
