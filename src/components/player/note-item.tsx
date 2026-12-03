"use client";

/**
 * Một dòng ghi chú trong panel (contract §3).
 *
 * Bấm vào mốc thời gian để seek video tới đúng giây đó. Sửa/xoá đều phải xác
 * nhận: ghi chú là công sức người học tự bỏ ra, xoá nhầm là mất thật.
 */

import { useEffect, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatCueTime } from "@/lib/vtt-parser";
import { MAX_NOTE_CONTENT_LENGTH, type Note } from "@/services/notes.service";

interface NoteItemProps {
  note: Note;
  /** Bấm mốc thời gian → seek tới giây này. */
  onSeek: (timestampSeconds: number) => void;
  onSave: (content: string) => void;
  onDelete: () => void;
  isSaving?: boolean;
  /** Hiện tên chương/bài khi xem ở chế độ "Tất cả". */
  showLesson?: boolean;
}

export function NoteItem({
  note,
  onSeek,
  onSave,
  onDelete,
  isSaving,
  showLesson,
}: NoteItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  // Note đổi từ bên ngoài (refetch) thì bỏ bản nháp đang sửa dở.
  useEffect(() => {
    setDraft(note.content);
  }, [note.content]);

  const isDraftTooLong = draft.length > MAX_NOTE_CONTENT_LENGTH;

  const handleSave = () => {
    const content = draft.trim();
    if (!content || content === note.content || content.length > MAX_NOTE_CONTENT_LENGTH) {
      setIsEditing(false);
      return;
    }
    onSave(content);
    setIsEditing(false);
  };

  return (
    <li className="rounded-xl border border-border bg-card px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() => onSeek(note.timestamp_seconds)}
          className="h-auto rounded-md bg-primary-50 px-2 py-0.5 font-mono text-xs text-primary-600 hover:bg-primary-100 dark:bg-primary-500/10 dark:text-primary-400 dark:hover:bg-primary-500/15"
          title="Tới đoạn này trong video"
        >
          {formatCueTime(note.timestamp_seconds)}
        </Button>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsEditing((v) => !v)}
            className="h-6 w-6 rounded text-muted-foreground hover:text-muted-foreground"
            aria-label="Sửa ghi chú"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsConfirmingDelete(true)}
            className="h-6 w-6 rounded text-muted-foreground hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10"
            aria-label="Xoá ghi chú"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {showLesson && (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {note.section_title} • {note.lesson_title}
        </p>
      )}

      {isEditing ? (
        <div className="mt-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            maxLength={MAX_NOTE_CONTENT_LENGTH + 200}
            className={cn(
              "min-h-0 px-2.5 text-sm text-foreground",
              isDraftTooLong && "border-red-300 dark:border-red-500/30"
            )}
            placeholder="Nội dung ghi chú"
          />
          <p className={cn("mt-1 text-xs", isDraftTooLong ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
            {draft.length}/{MAX_NOTE_CONTENT_LENGTH}
            {isDraftTooLong && " — vượt quá giới hạn, hãy rút gọn lại"}
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setDraft(note.content);
                setIsEditing(false);
              }}
              className="h-auto px-2.5 py-1 text-xs font-normal text-muted-foreground"
            >
              Huỷ
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={isSaving || isDraftTooLong}
              className="h-auto px-3 py-1 text-xs"
            >
              Lưu
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground">{note.content}</p>
      )}

      {isConfirmingDelete && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-red-50 px-2.5 py-1.5 dark:bg-red-500/10">
          <span className="text-xs text-red-700 dark:text-red-300">Xoá ghi chú này?</span>
          <div className="flex gap-1.5">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsConfirmingDelete(false)}
              className="h-auto rounded px-2 py-0.5 text-xs font-normal text-muted-foreground hover:bg-card"
            >
              Giữ lại
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setIsConfirmingDelete(false);
                onDelete();
              }}
              className="h-auto rounded px-2 py-0.5 text-xs"
            >
              Xoá
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
