"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, Loader2, X } from "lucide-react";
import { Button, ToggleGroup, ToggleGroupItem } from "@/components/ui";
import { cn } from "@/lib/utils";
import { AI_CHAT_MAX_ATTACHMENTS } from "@/services/ai.service";
import { ATTACHMENT_LIMIT_MESSAGE, isSameAttachment, type AiAttachmentItem } from "./ai-attachments";
import {
  ATTACH_SOURCE_LABELS,
  fetchChildOptions,
  fetchClassOptions,
  fetchCourseOptions,
  fetchLessonOptions,
  fetchSessionOptions,
  type AttachOption,
  type AttachSourceKey,
} from "./ai-attach-sources";

interface Props {
  userId: string;
  role: string | null;
  sources: AttachSourceKey[];
  selected: AiAttachmentItem[];
  onToggle: (item: AiAttachmentItem) => void;
  onClose: () => void;
}

const EMPTY_TEXT: Record<AttachSourceKey, string> = {
  courses: "Bạn chưa có khoá học nào.",
  lessons: "Khoá học này chưa có bài học.",
  sessions: "Chưa có buổi học nào gần đây.",
  children: "Bạn chưa liên kết với tài khoản của con.",
  classes: "Bạn chưa phụ trách lớp nào.",
};

/** Dữ liệu của một nhóm. Nhóm "Bài học" cần chọn khoá trước (`courseId`), chưa chọn thì liệt kê khoá để chọn. */
function useOptions(source: AttachSourceKey, userId: string, role: string | null, courseId: string | null) {
  const pickingCourse = source === "lessons" && !courseId;
  return useQuery<AttachOption[]>({
    queryKey: ["ai-attach", userId, role, pickingCourse ? "courses" : source, source === "lessons" ? courseId : null],
    queryFn: () => {
      if (source === "courses" || pickingCourse) return fetchCourseOptions(role);
      if (source === "lessons") return fetchLessonOptions(courseId as string);
      if (source === "sessions") return fetchSessionOptions();
      if (source === "children") return fetchChildOptions();
      return fetchClassOptions();
    },
    staleTime: 60_000,
  });
}

/**
 * Bảng chọn mục đính kèm, mở ngay trên khung nhập. Không phải hộp thoại chặn: Esc chỉ đóng bảng này (không đóng ngăn
 * trợ lý), và focus quay về nút "Đính kèm" do nơi gọi xử lý trong `onClose`.
 */
export function AiAttachPicker({ userId, role, sources, selected, onToggle, onClose }: Props) {
  const [source, setSource] = useState<AttachSourceKey>(sources[0]);
  const [course, setCourse] = useState<AttachOption | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pickingCourse = source === "lessons" && !course;
  const { data, isLoading, isError, refetch } = useOptions(source, userId, role, course?.id ?? null);
  const options = data ?? [];
  const full = selected.length >= AI_CHAT_MAX_ATTACHMENTS;

  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, []);

  return (
    <div
      ref={panelRef}
      role="group"
      aria-label="Chọn mục đính kèm"
      data-dismiss-scope
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // Đánh dấu đã xử lý để ngăn trợ lý bọc ngoài không đóng theo.
        e.preventDefault();
        onClose();
      }}
      className="mb-2 rounded-2xl border border-border bg-card p-3 shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Đính kèm vào câu hỏi</p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Đóng bảng đính kèm"
          className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {sources.length > 1 && (
        <ToggleGroup
          type="single"
          value={source}
          onValueChange={(key) => {
            // Bấm lại nhóm đang chọn thì Radix trả chuỗi rỗng: giữ nguyên nhóm hiện tại.
            if (!key) return;
            setSource(key as AttachSourceKey);
            setCourse(null);
          }}
          aria-label="Nhóm mục đính kèm"
          className="mt-2 flex-wrap justify-start gap-1.5"
        >
          {sources.map((key) => (
            <ToggleGroupItem
              key={key}
              value={key}
              className="h-auto min-w-0 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-blue-500 data-[state=on]:border-blue-200 data-[state=on]:bg-blue-50 data-[state=on]:text-blue-700"
            >
              {ATTACH_SOURCE_LABELS[key]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      {source === "lessons" && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          {course ? (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCourse(null)}
                className="h-auto gap-0.5 rounded-md px-1 py-0.5 text-xs text-blue-700 hover:bg-blue-50 hover:text-blue-700"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Chọn khoá khác
              </Button>
              <span className="truncate">· {course.title}</span>
            </>
          ) : (
            <span>Chọn khoá học để xem danh sách bài học.</span>
          )}
        </div>
      )}

      <div className="mt-2 max-h-56 overflow-y-auto" aria-busy={isLoading}>
        {isLoading ? (
          <p className="flex items-center gap-2 px-1 py-3 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Đang tải…
          </p>
        ) : isError ? (
          <p role="alert" className="px-1 py-3 text-xs text-red-600">
            Không tải được danh sách.{" "}
            <Button
              type="button"
              variant="link"
              onClick={() => void refetch()}
              className="h-auto p-0 text-xs font-medium text-red-600 underline dark:text-red-600"
            >
              Thử lại
            </Button>
          </p>
        ) : options.length === 0 ? (
          <p className="px-1 py-3 text-xs text-muted-foreground">{EMPTY_TEXT[pickingCourse ? "courses" : source]}</p>
        ) : (
          <ul className="space-y-1">
            {options.map((option) => {
              const isSelected = !pickingCourse && selected.some((a) => isSameAttachment(a, option));
              const blocked = !pickingCourse && full && !isSelected;
              return (
                <li key={`${option.kind}:${option.id}`}>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={blocked}
                    aria-pressed={pickingCourse ? undefined : isSelected}
                    onClick={() =>
                      pickingCourse
                        ? setCourse(option)
                        : onToggle({ kind: option.kind, id: option.id, title: option.title })
                    }
                    className={cn(
                      "h-auto w-full justify-start gap-2 whitespace-normal rounded-xl border px-3 py-2 text-left text-sm font-normal",
                      isSelected ? "border-blue-200 bg-blue-50 hover:bg-blue-50" : "border-transparent hover:bg-muted"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-foreground">{option.title}</span>
                      {option.subtitle && (
                        <span className="block truncate text-xs text-muted-foreground">{option.subtitle}</span>
                      )}
                    </span>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-2 text-[11px] text-muted-foreground" role="status">
        {full ? ATTACHMENT_LIMIT_MESSAGE : `Đã chọn ${selected.length}/${AI_CHAT_MAX_ATTACHMENTS} mục.`}
      </p>
    </div>
  );
}
