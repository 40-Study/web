"use client";
import { BookOpen } from "lucide-react";
import { Badge, BadgeRemoveButton } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MAX_CONTEXT_LESSONS } from "@/lib/open-design/project";

export type ContextLesson = { id: string; title: string; course_title: string };

/**
 * Chip các bài giảng đang gắn làm bối cảnh cho AI, nằm trong hàng nút dưới ô nhập (chip xanh nhạt có biểu tượng sách);
 * bấm tên chip mở lại bộ chọn bài giảng, nút x bỏ gắn. Không có bài nào thì không chiếm chỗ.
 */
export function LessonContextChips({
  lessons,
  disabled,
  onRemove,
  onPick,
}: {
  lessons: ContextLesson[];
  disabled: boolean;
  onRemove: (id: string) => void;
  onPick?: () => void;
}) {
  return (
    <>
      {lessons.map((lesson) => (
        <Badge
          key={lesson.id}
          variant="secondary"
          className="h-9 max-w-full justify-start gap-1.5 rounded-full border-0 bg-primary/10 py-0 pl-3 pr-1 text-sm font-normal text-primary"
          title={`${lesson.course_title} › ${lesson.title}`}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          <Button
            type="button"
            variant="ghost"
            disabled={disabled || !onPick}
            aria-label={`Đổi bài giảng đã gắn: ${lesson.title}`}
            className="h-auto min-w-0 p-0 text-sm font-normal text-primary hover:bg-transparent hover:text-primary"
            onClick={onPick}
          >
            <span className="max-w-[16rem] truncate">{lesson.title}</span>
          </Button>
          <BadgeRemoveButton
            aria-label={`Bỏ gắn bài giảng ${lesson.title}`}
            disabled={disabled}
            className="my-0 mr-0 h-6 w-6 text-primary/70 hover:text-primary"
            onClick={() => onRemove(lesson.id)}
          />
        </Badge>
      ))}
    </>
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
