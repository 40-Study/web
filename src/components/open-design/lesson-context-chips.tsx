"use client";
import { BookOpen } from "lucide-react";
import { Badge, BadgeRemoveButton } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MAX_CONTEXT_LESSONS } from "@/lib/open-design/project";

export type ContextLesson = { id: string; title: string; course_title: string };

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
        <Badge
          key={lesson.id}
          variant="outline"
          className="max-w-full justify-start gap-1.5 border-primary/30 bg-primary/5 py-1 font-normal text-foreground"
          title={`${lesson.course_title} › ${lesson.title}`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">{lesson.title}</span>
          <small className="hidden truncate text-muted-foreground sm:inline">
            {lesson.course_title}
          </small>
          <BadgeRemoveButton
            aria-label={`Bỏ gắn bài giảng ${lesson.title}`}
            disabled={disabled}
            className="my-0 mr-0 h-5 w-5 text-muted-foreground hover:text-foreground"
            onClick={() => onRemove(lesson.id)}
          />
        </Badge>
      ))}
      <Button
        type="button"
        variant="ghost"
        disabled={disabled}
        className="h-auto max-w-full gap-1.5 rounded-full border border-dashed px-2.5 py-1 text-xs font-normal text-muted-foreground hover:border-primary/50 hover:bg-transparent hover:text-primary"
        onClick={onPick}
      >
        <BookOpen className="h-3.5 w-3.5" />
        {lessons.length
          ? `Chọn bài giảng (${lessons.length}/${MAX_CONTEXT_LESSONS})`
          : "Gắn bài giảng để AI đọc"}
      </Button>
    </div>
  );
}
