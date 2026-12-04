"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Check,
  GraduationCap,
  ListChecks,
  Loader2,
  Presentation,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { MAX_CONTEXT_LESSONS } from "@/lib/open-design/project";
import { COURSE_UNDER_REVIEW } from "./save-to-lesson-confirm-dialog";
import { openDesignService } from "@/services/open-design.service";
import { Label } from "@/components/ui/label";

export interface PickedLesson {
  id: string;
  title: string;
  course_id: string;
  course_title: string;
  section_title: string;
  /** Trạng thái khoá học chứa bài giảng (draft, pending_review, published…). */
  course_status?: string;
}

const PICKER_EMPTY =
  "flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground";
const PICKER_TAG = "shrink-0 rounded-md bg-muted px-1.5 font-normal text-muted-foreground";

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
  hint,
  multiple = false,
  lockReviewCourses = false,
  initialLessonIds,
  onConfirmMany,
  busy = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  initialLessonId?: string;
  /** Dòng phụ mờ dưới mô tả, vd. lý do AI đề xuất bài giảng đã chọn sẵn. */
  hint?: string;
  multiple?: boolean;
  /** Chọn nơi LƯU: bài giảng của khoá đang chờ duyệt bị khoá (backend từ chối nội dung mới). */
  lockReviewCourses?: boolean;
  initialLessonIds?: string[];
  onConfirmMany?: (lessons: PickedLesson[]) => void;
  busy?: boolean;
  onConfirm: (lesson: PickedLesson) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const selectionKey = JSON.stringify(
    multiple ? (initialLessonIds ?? []) : initialLessonId ? [initialLessonId] : []
  );
  useEffect(() => {
    if (open) {
      setSelected(JSON.parse(selectionKey));
      setQuery("");
    }
  }, [open, selectionKey]);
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
            course_status: course.status,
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
  const picked = selected.flatMap((id) => lessons.find((l) => l.id === id) ?? []);
  const toggle = (id: string) =>
    setSelected((current) =>
      !multiple
        ? [id]
        : current.includes(id)
          ? current.filter((v) => v !== id)
          : current.length < MAX_CONTEXT_LESSONS
            ? [...current, id]
            : current
    );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="teaching-tools max-w-xl gap-0 p-0">
        <div className="border-b p-5 pb-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="mt-1">{description}</DialogDescription>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
          <Label className="mt-4 flex items-center gap-2 rounded-lg border border-input bg-card px-3 py-2 transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
            <Search className="h-4 w-4 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <Input
                autoFocus
                className="h-auto border-0 bg-transparent p-0 text-sm shadow-none hover:border-0 focus-visible:border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm khoá học, chương hoặc bài giảng…"
              />
            </div>
          </Label>
        </div>
        <div className="max-h-[min(55vh,460px)] overflow-y-auto px-3 py-2" role="group" aria-label="Bài giảng">
          {outline.isPending && (
            <p className={PICKER_EMPTY}>
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tải khoá học…
            </p>
          )}
          {outline.isError && <p className={PICKER_EMPTY}>Không tải được danh sách khoá học.</p>}
          {outline.isSuccess && lessons.length === 0 && (
            <p className={PICKER_EMPTY}>
              Bạn chưa có bài giảng nào. Hãy tạo khoá học và bài giảng trước.
            </p>
          )}
          {Object.entries(groups).map(([key, items]) => {
            const [course, section] = key.split("\u0000");
            return (
              <div key={key} className="py-1.5">
                <p className="flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-muted-foreground">
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span className="truncate">{course}</span>
                  <span className="opacity-50">›</span>
                  <span className="truncate font-normal">{section}</span>
                </p>
                {items.map((lesson) => (
                  // ui-primitives-ignore: hàng chọn có nội dung phong phú (biểu tượng, tiêu đề, thẻ), Checkbox/RadioGroupItem không chứa được; vai trò + aria-checked giữ nguyên
                  <Button
                    key={lesson.id}
                    type="button"
                    variant="ghost"
                    role={multiple ? "checkbox" : "radio"}
                    aria-label={lesson.title}
                    aria-checked={selected.includes(lesson.id)}
                    disabled={
                      busy ||
                      (lockReviewCourses && lesson.course_status === COURSE_UNDER_REVIEW) ||
                      (multiple &&
                        selected.length >= MAX_CONTEXT_LESSONS &&
                        !selected.includes(lesson.id))
                    }
                    className={cn(
                      "h-auto w-full justify-start gap-2.5 whitespace-normal px-2.5 py-2 text-left text-sm font-normal focus-visible:ring-primary focus-visible:ring-offset-0",
                      selected.includes(lesson.id) && "bg-primary/10 ring-1 ring-primary/40"
                    )}
                    onClick={() => toggle(lesson.id)}
                  >
                    <BookOpen className="h-4 w-4 shrink-0 opacity-60" />
                    <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                    {lockReviewCourses && lesson.course_status === COURSE_UNDER_REVIEW && (
                      <Badge className={PICKER_TAG} title="Khoá học đang chờ duyệt nên chưa thể lưu thêm nội dung">
                        Đang chờ duyệt
                      </Badge>
                    )}
                    {lesson.types.slice(0, 3).map((t) => (
                      <Badge key={t} className={PICKER_TAG}>
                        {typeLabel[t] ?? t}
                      </Badge>
                    ))}
                    {selected.includes(lesson.id) && <Check className="h-4 w-4 text-primary" />}
                  </Button>
                ))}
              </div>
            );
          })}
        </div>
        {multiple && (
          <p className="px-5 py-2 text-sm text-muted-foreground" role="status">
            Đã chọn {selected.length}/{MAX_CONTEXT_LESSONS} bài giảng. Lựa chọn được giữ khi tìm
            kiếm.
          </p>
        )}
        <div className="flex items-center justify-end gap-2 border-t p-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button
            disabled={(!multiple && picked.length === 0) || busy}
            onClick={() => (multiple ? onConfirmMany?.(picked) : picked[0] && onConfirm(picked[0]))}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {confirmLabel}
            {multiple && selected.length > 0 ? ` (${selected.length})` : ""}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
