"use client";

/**
 * Panel ghi chú theo mốc thời gian (contract §3).
 *
 * Ba việc panel này làm:
 *  - "Thêm ghi chú tại mm:ss" — lấy giây hiện tại của video làm mốc, không bắt
 *    người học tự gõ số.
 *  - Lọc "Trong chương hiện tại" / "Tất cả" — hai nguồn API khác nhau theo contract.
 *  - Sắp xếp theo mốc thời gian hoặc theo lúc tạo.
 *
 * Khi backend chưa có endpoint (`/courses/:id/notes` chưa triển khai), danh sách
 * rỗng và panel hiện empty state — không có lỗi đỏ.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Loader2, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { formatCueTime } from "@/lib/vtt-parser";
import { NoteItem } from "./note-item";
import {
  useCourseNotes,
  useCreateNote,
  useDeleteNote,
  useLessonNotes,
  useUpdateNote,
} from "@/hooks/queries/use-notes";
import { MAX_NOTE_CONTENT_LENGTH, type NoteSort } from "@/services/notes.service";

/** Câu empty state theo yêu cầu — không đổi thành câu khác. */
export const NOTES_EMPTY_MESSAGE = "Hãy ghi chép để nhớ những gì bạn đã học!";

type NoteScope = "section" | "all";

interface LessonNotesPanelProps {
  lessonId: string;
  courseId: string;
  /** Chương của bài đang học — dùng cho bộ lọc "Trong chương hiện tại". */
  sectionId?: string;
  /** Giây hiện tại của video, đọc từ player. */
  currentTime: number;
  onSeek: (timestampSeconds: number) => void;
  /**
   * Tăng lên 1 mỗi lần người học bấm `B` (contract §7). Panel không tự nghe phím
   * vì phím tắt thuộc về trang — ở đây chỉ phản ứng khi được yêu cầu mở ô soạn.
   */
  composeToken?: number;
  /** Nội dung ghép sẵn từ transcript ("Thêm vào ghi chú", contract §4). */
  prefill?: { text: string; timestampSeconds: number } | null;
}

export function LessonNotesPanel({
  lessonId,
  courseId,
  sectionId,
  currentTime,
  onSeek,
  composeToken = 0,
  prefill,
}: LessonNotesPanelProps) {
  const [scope, setScope] = useState<NoteScope>("section");
  const [sort, setSort] = useState<NoteSort>("newest");
  const [isAdding, setIsAdding] = useState(false);
  const [draft, setDraft] = useState("");
  /** Mốc giây gắn với nội dung đang soạn — đổi khi ghép từ transcript. */
  const [draftTimestamp, setDraftTimestamp] = useState<number | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);

  // Phím `B`: mở ô soạn và đưa con trỏ vào luôn, người học không phải bấm thêm.
  useEffect(() => {
    if (composeToken <= 0) return;
    setIsAdding(true);
    setDraftTimestamp(null);
    draftRef.current?.focus();
  }, [composeToken]);

  useEffect(() => {
    if (!prefill) return;
    setDraft(prefill.text);
    setDraftTimestamp(prefill.timestampSeconds);
    setIsAdding(true);
  }, [prefill]);

  // BLOCKER review vòng 1 (#6): bộ lọc bị đảo — "Tất cả" từng gọi
  // `useLessonNotes(lessonId)`, chỉ trả ghi chú của MỘT bài, còn
  // `GET /courses/:id/notes` không `section_id` (đúng nghĩa "Tất cả các
  // chương" theo §3) không bao giờ được gọi. Đúng phải là: cả hai chế độ lọc
  // ("Trong chương hiện tại" / "Tất cả") đều dùng CÙNG MỘT endpoint
  // `GET /courses/:id/notes`, khác nhau ở có/không `section_id`.
  // `useLessonNotes` chỉ còn là phương án dự phòng khi thiếu `courseId`.
  const courseQuery = useCourseNotes(courseId || undefined, {
    sectionId: scope === "section" ? sectionId : undefined,
    sort,
  });
  const lessonQuery = useLessonNotes(courseId ? undefined : lessonId);

  const notes = courseId ? courseQuery.data : lessonQuery.data;
  const isLoading = courseId ? courseQuery.isLoading : lessonQuery.isLoading;

  const createNote = useCreateNote(lessonId);
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();

  const sortedNotes = useMemo(() => {
    const list = [...(notes ?? [])];
    if (sort === "newest") {
      return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return list.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [notes, sort]);

  const isDraftTooLong = draft.length > MAX_NOTE_CONTENT_LENGTH;

  const handleCreate = () => {
    const content = draft.trim();
    if (!content || content.length > MAX_NOTE_CONTENT_LENGTH) return;
    createNote.mutate(
      {
        // Mốc của ghi chú ghép từ transcript ưu tiên hơn giây đang phát — ghi chú
        // phải trỏ về câu nói, không phải về chỗ video tình cờ đang đứng.
        timestamp_seconds: Math.floor(draftTimestamp ?? currentTime),
        content,
      },
      {
        onSuccess: () => {
          setDraft("");
          setDraftTimestamp(null);
          setIsAdding(false);
        },
      }
    );
  };

  const openComposer = () => {
    setDraftTimestamp(null);
    setIsAdding((v) => !v);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <Button
          type="button"
          onClick={openComposer}
          className="h-auto w-full gap-2 rounded-xl px-3 py-2 text-sm"
        >
          <StickyNote className="h-4 w-4" aria-hidden="true" />
          Thêm ghi chú tại {formatCueTime(draftTimestamp ?? currentTime)}
        </Button>

        {isAdding && (
          <div className="mt-3">
            <Textarea
              ref={draftRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Bạn vừa học được điều gì?"
              // `maxLength` chỉ chặn gõ thêm bằng phím — vẫn kiểm tra `isDraftTooLong`
              // riêng vì dán (paste) một đoạn dài bỏ qua `maxLength` của DOM.
              maxLength={MAX_NOTE_CONTENT_LENGTH + 200}
              aria-label="Nội dung ghi chú"
              className={cn(
                "min-h-0 px-2.5 text-sm text-foreground",
                isDraftTooLong && "border-red-300 dark:border-red-500/30"
              )}
            />
            <div className="mt-1 flex items-center justify-between">
              <p className={cn("text-xs", isDraftTooLong ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>
                {draft.length}/{MAX_NOTE_CONTENT_LENGTH}
                {isDraftTooLong && " — vượt quá giới hạn, hãy rút gọn lại"}
              </p>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft("");
                  setDraftTimestamp(null);
                  setIsAdding(false);
                }}
                className="h-auto px-2.5 py-1.5 text-xs font-normal text-muted-foreground"
              >
                Huỷ
              </Button>
              <Button
                type="button"
                onClick={handleCreate}
                disabled={createNote.isPending || !draft.trim() || isDraftTooLong}
                className="h-auto px-3 py-1.5 text-xs"
              >
                {createNote.isPending ? "Đang lưu..." : "Lưu ghi chú"}
              </Button>
            </div>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2">
          {/* Luôn có đúng một lựa chọn: bỏ chọn (value rỗng) bị bỏ qua. */}
          <ToggleGroup
            type="single"
            value={scope}
            onValueChange={(v) => v && setScope(v as NoteScope)}
            aria-label="Phạm vi ghi chú"
            className="gap-0 rounded-lg bg-muted p-0.5"
          >
            <ScopeItem value="section">Trong chương hiện tại</ScopeItem>
            <ScopeItem value="all">Tất cả</ScopeItem>
          </ToggleGroup>

          <Select value={sort} onValueChange={(v) => setSort(v as NoteSort)}>
            <SelectTrigger
              aria-label="Sắp xếp ghi chú"
              className="h-auto w-auto gap-1 px-2 py-1 text-xs text-muted-foreground"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Mới nhất</SelectItem>
              <SelectItem value="oldest">Cũ nhất</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-gray-300" />
          </div>
        ) : sortedNotes.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <StickyNote className="h-8 w-8 text-gray-200" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">{NOTES_EMPTY_MESSAGE}</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {sortedNotes.map((note) => (
              <NoteItem
                key={note.id}
                note={note}
                showLesson={scope === "all"}
                onSeek={onSeek}
                // Review vòng 1 (#26 nhỏ): `updateNote` dùng chung một mutation
                // cho mọi ghi chú — so `variables?.noteId` để chỉ nút Lưu của
                // ĐÚNG ghi chú đang sửa bị mờ, không phải tất cả.
                isSaving={updateNote.isPending && updateNote.variables?.noteId === note.id}
                onSave={(content) => updateNote.mutate({ noteId: note.id, data: { content } })}
                onDelete={() => deleteNote.mutate(note.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ScopeItem({ value, children }: { value: NoteScope; children: ReactNode }) {
  return (
    <ToggleGroupItem
      value={value}
      className="h-auto min-w-0 rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-primary-600 data-[state=on]:shadow-sm dark:data-[state=on]:text-primary-400"
    >
      {children}
    </ToggleGroupItem>
  );
}
