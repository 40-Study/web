"use client";
import { BookOpen, X } from "lucide-react";
import { MAX_CONTEXT_LESSONS } from "@/lib/open-design/project";

export type ContextLesson = { id: string; title: string; course_title: string };

const CHIP_BASE = "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs";

/** Chip các bài giảng đang gắn làm bối cảnh cho AI, trên đầu ô nhập. */
export function LessonContextChips({
  lessons,
  disabled,
  onRemove,
  onPick,
}: {
  lessons: ContextLesson[];
  disabled: boolean;
  onRemove: (id: string) => void;
  onPick: () => void;
}) {
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {lessons.map((lesson) => (
        <span
          key={lesson.id}
          className={`${CHIP_BASE} border-primary/30 bg-primary/5 text-foreground`}
          title={`${lesson.course_title} › ${lesson.title}`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">{lesson.title}</span>
          <small className="hidden truncate text-muted-foreground sm:inline">
            {lesson.course_title}
          </small>
          <button
            type="button"
            aria-label={`Bỏ gắn bài giảng ${lesson.title}`}
            disabled={disabled}
            className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            onClick={() => onRemove(lesson.id)}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <button
        type="button"
        disabled={disabled}
        className={`${CHIP_BASE} border-dashed text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:pointer-events-none disabled:opacity-50`}
        onClick={onPick}
      >
        <BookOpen className="h-3.5 w-3.5" />
        {lessons.length
          ? `Chọn bài giảng (${lessons.length}/${MAX_CONTEXT_LESSONS})`
          : "Gắn bài giảng để AI đọc"}
      </button>
    </div>
  );
}
