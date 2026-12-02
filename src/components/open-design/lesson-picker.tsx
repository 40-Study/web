"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  BookmarkPlus,
  Check,
  ExternalLink,
  GraduationCap,
  ListChecks,
  Loader2,
  Presentation,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { OutputKind, SaveTarget, SavedRecord } from "@/lib/open-design/project";
import { openDesignService } from "@/services/open-design.service";

export interface PickedLesson {
  id: string;
  title: string;
  course_id: string;
  course_title: string;
  section_title: string;
}

const typeLabel: Record<string, string> = {
  video: "Video",
  article: "Bài đọc",
  quiz: "Quiz",
  exercise: "Bài tập",
  livestream: "Live",
};

/** Chọn một bài giảng trong các khoá học giáo viên phụ trách (GET /open-design/context). */
export function LessonPickerDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  initialLessonId,
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  initialLessonId?: string;
  busy?: boolean;
  onConfirm: (lesson: PickedLesson) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | undefined>(initialLessonId);
  useEffect(() => {
    if (open) setSelected(initialLessonId);
  }, [open, initialLessonId]);
  const outline = useQuery({
    queryKey: ["open-design-context"],
    queryFn: ({ signal }) => openDesignService.context(signal),
    enabled: open,
    staleTime: 60_000,
  });
  const lessons = useMemo(() => {
    const out: (PickedLesson & { types: string[] })[] = [];
    for (const course of outline.data ?? [])
      for (const section of course.sections ?? [])
        for (const lesson of section.lessons ?? [])
          out.push({
            id: lesson.id,
            title: lesson.title,
            course_id: course.id,
            course_title: course.title,
            section_title: section.title,
            types: lesson.content_types ?? [],
          });
    return out;
  }, [outline.data]);
  const q = query.trim().toLocaleLowerCase();
  const filtered = q
    ? lessons.filter((l) =>
        `${l.course_title} ${l.section_title} ${l.title}`.toLocaleLowerCase().includes(q)
      )
    : lessons;
  const groups = filtered.reduce<Record<string, typeof filtered>>((acc, lesson) => {
    const key = `${lesson.course_title}\u0000${lesson.section_title}`;
    (acc[key] ??= []).push(lesson);
    return acc;
  }, {});
  const picked = lessons.find((l) => l.id === selected);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="teaching-tools max-w-xl gap-0 p-0">
        <div className="border-b p-5 pb-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="mt-1">{description}</DialogDescription>
          <label className="od-picker-search mt-4">
            <Search className="h-4 w-4 opacity-60" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm khoá học, chương hoặc bài giảng…"
            />
          </label>
        </div>
        <div className="od-picker-list" role="listbox" aria-label="Bài giảng">
          {outline.isPending && (
            <p className="od-picker-empty">
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tải khoá học…
            </p>
          )}
          {outline.isError && <p className="od-picker-empty">Không tải được danh sách khoá học.</p>}
          {outline.isSuccess && lessons.length === 0 && (
            <p className="od-picker-empty">
              Bạn chưa có bài giảng nào. Hãy tạo khoá học và bài giảng trước.
            </p>
          )}
          {Object.entries(groups).map(([key, items]) => {
            const [course, section] = key.split("\u0000");
            return (
              <div key={key} className="od-picker-group">
                <p className="od-picker-group-title">
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span className="truncate">{course}</span>
                  <span className="opacity-50">›</span>
                  <span className="truncate font-normal">{section}</span>
                </p>
                {items.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    role="option"
                    aria-selected={selected === lesson.id}
                    className="od-picker-item"
                    onClick={() => setSelected(lesson.id)}
                  >
                    <BookOpen className="h-4 w-4 shrink-0 opacity-60" />
                    <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                    {lesson.types.slice(0, 3).map((t) => (
                      <span key={t} className="od-picker-type">
                        {typeLabel[t] ?? t}
                      </span>
                    ))}
                    {selected === lesson.id && <Check className="h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-end gap-2 border-t p-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button disabled={!picked || busy} onClick={() => picked && onConfirm(picked)}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Thẻ dưới câu trả lời của AI: đề xuất lưu bản nháp vào bài giảng, hoặc báo đã lưu. */
export function SaveToLessonCard({
  kind,
  target,
  saved,
  saving,
  disabled,
  onSave,
  onChoose,
}: {
  kind: OutputKind;
  target?: SaveTarget;
  saved?: SavedRecord;
  saving: boolean;
  disabled: boolean;
  onSave: (target: SaveTarget) => void;
  onChoose: () => void;
}) {
  const KindIcon = kind === "slides" ? Presentation : ListChecks;
  if (saved)
    return (
      <div className="od-save-card od-save-card--done">
        <span className="od-save-icon">
          <Check className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <strong>Đã lưu vào bài giảng</strong>
          <small className="truncate">
            {saved.course_title} › {saved.lesson_title}
          </small>
        </span>
        <Link className="od-save-link" href={`/teacher/courses/${saved.course_id}/edit`}>
          Mở khoá học <ExternalLink className="h-3 w-3" />
        </Link>
      </div>
    );
  return (
    <div className={cn("od-save-card", !target && "od-save-card--muted")}>
      <span className="od-save-icon">
        {target ? <BookmarkPlus className="h-4 w-4" /> : <KindIcon className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <strong>{target ? "Lưu vào bài giảng đề xuất" : "Đưa bản nháp vào bài giảng"}</strong>
        <small className="truncate">
          {target
            ? `${target.course_title} › ${target.lesson_title}${target.reason ? ` · ${target.reason}` : ""}`
            : kind === "slides"
              ? "Lưu thành bài đọc trong một bài giảng của bạn"
              : "Lưu thành quiz có đáp án trong một bài giảng của bạn"}
        </small>
      </span>
      {target && (
        <Button size="sm" disabled={disabled || saving} onClick={() => onSave(target)}>
          {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          Lưu
        </Button>
      )}
      <Button
        size="sm"
        variant={target ? "ghost" : "outline"}
        disabled={disabled || saving}
        onClick={onChoose}
      >
        {target ? "Chọn bài khác" : "Chọn bài giảng"}
      </Button>
    </div>
  );
}
