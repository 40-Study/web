"use client";
import { BookOpen } from "lucide-react";
import { Badge, BadgeRemoveButton } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MAX_CONTEXT_LESSONS } from "@/lib/open-design/project";

export type ContextLesson = { id: string; title: string; course_title: string };

/** Chip các bài giảng đang gắn làm bối cảnh cho AI, trên đầu ô nhập; không có bài nào thì không chiếm chỗ. */
export function LessonContextChips({
  lessons,
  disabled,
  onRemove,
}: {
  lessons: ContextLesson[];
  disabled: boolean;
  onRemove: (id: string) => void;
}) {
  if (!lessons.length) return null;
  return (
    <div className="mb-1.5 flex flex-wrap gap-1.5">
      {lessons.map((lesson) => (
        <Badge
          key={lesson.id}
          variant="outline"
          className="max-w-full justify-start gap-1.5 border-primary/30 bg-primary/5 py-0.5 font-normal text-foreground"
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
    </div>
  );
}

/** Nút gắn / chọn bài giảng làm bối cảnh: biểu tượng nhỏ trong hàng nút dưới ô nhập, số bài đã chọn nằm cạnh. */
export function LessonPickButton({ count, disabled, onPick }: { count: number; disabled: boolean; onPick: () => void }) {
  const label = count ? `Chọn bài giảng (${count}/${MAX_CONTEXT_LESSONS})` : "Gắn bài giảng để AI đọc";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          aria-label={label}
          className={count ? "h-8 gap-1 px-2 text-xs font-normal text-primary" : "h-8 w-8 p-0 text-muted-foreground hover:text-foreground"}
          onClick={onPick}
        >
          <BookOpen className="h-4 w-4" />
          {count > 0 && <span>{count}</span>}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}
