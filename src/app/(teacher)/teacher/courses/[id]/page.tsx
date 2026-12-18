"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { useParams, useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Bell,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Film,
  GripVertical,
  Loader2,
  Monitor,
  Pencil,
  Play,
  Plus,
  Radio,
  Settings,
  Trash2,
  Users,
  X,
  Code,
  ClipboardList,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ResourceLoadError, ResourceUnavailable, isResourceUnavailableError, unavailableStatus } from "@/components/common/resource-unavailable";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CourseReviewsTab } from "./_components/course-reviews-tab";
import { cn } from "@/lib/utils";
import { isUuid } from "@/lib/uuid";
import { useCourse } from "@/hooks/queries/use-courses";
import { CourseReviewPanel, CourseStatusBadge } from "@/components/teacher/course-review-status";
import { DeleteLessonContentDialog } from "@/components/teacher/delete-lesson-content-dialog";
import {
  putVideoChunk,
  throwIfUploadCancelled,
  VideoUploadCancelledError,
  videoUploadErrorMessage,
} from "@/lib/video-chunk-upload";
import { useSections, useCreateSection, useReorderSections, useDeleteSection, sectionKeys } from "@/hooks/queries/use-sections";
import { useCreateLesson, useReorderLessons, useDeleteLesson } from "@/hooks/queries/use-lessons";
import {
  countByTitle,
  isUncertainOutcomeError,
  reconcileUncertainOutcome,
  UNCERTAIN_OUTCOME_TITLE,
  uncertainOutcomeDescription,
} from "@/lib/uncertain-mutation";
import { useLessonContents, useCreateLessonContent, useDeleteLessonContent } from "@/hooks/queries/use-lesson-content";
import { lessonContentService, type LessonContent, type CreateContentDTO } from "@/services/lesson-content.service";
import { useHlsSource } from "@/hooks/use-hls-source";
import { useLessonVideoSource } from "@/hooks/use-lesson-video-source";
import { pickVideoSource, VIDEO_PROCESSING_MESSAGE } from "@/lib/hls-playback";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { Section } from "@/types/section";
import type { Lesson } from "@/types/lesson";
import {
  AddContentModal,
  type ContentData,
  type ContentSubmitResult,
} from "@/components/teacher/add-content-modal";
import { useCreateLiveSession } from "@/hooks/queries/use-live-sessions";
import { useAuthStore } from "@/stores/auth.store";
import { classKeys, useClasses } from "@/hooks/queries/use-classes";
import { selectableClasses } from "@/lib/class-status";
import { lessonContentKeys } from "@/hooks/queries/use-lesson-content";
import { submitLivestreamContent } from "@/lib/livestream";
import { getErrorMessage } from "@/lib/error-messages";
import { LIVESTREAM_NOT_READY_HINT, resolveLivestreamRoomHref } from "@/lib/lesson-content-link";
import { formatLessonDuration, parseLessonDuration } from "@/lib/lesson-duration";
import { parseLessonMinutes } from "@/lib/lesson-minutes";
import { VideoDurationField } from "@/components/teacher/video-duration-field";
import { ClassCreateForm } from "@/components/teacher/class-create-form";
import { CourseNoActiveClassCallout } from "@/components/teacher/course-no-active-class-callout";
import { CourseDeliveryModeBadge } from "@/components/course/course-delivery-mode-badge";
import { QuizDuplicateButton } from "@/components/teacher/quiz-duplicate-button";
import { QuizSettingsEditor, type QuizSettingsEditState } from "@/components/teacher/quiz-settings-editor";
import { quizKeys } from "@/hooks/queries/use-quiz";
import { getClassStatusLabel } from "@/lib/class-status";
import { DEFAULT_QUIZ_MAX_ATTEMPTS, DEFAULT_QUIZ_PASS_PERCENTAGE } from "@/lib/quiz-settings";
import { ExerciseSubmissionsPanel } from "@/components/teacher/exercise-submissions-panel";
import {
  ExerciseSettingsEditor,
  exerciseEditKeys,
  type ExerciseSettingsEditState,
} from "@/components/teacher/exercise-settings-editor";
import { applyExerciseEditPlan } from "@/components/teacher/exercise-edit-plan";
import { DeleteDraftCourseButton } from "../_components/delete-draft-course-button";
import { EditSectionDialog } from "./_components/edit-section-dialog";
import { EditLessonDialog } from "./_components/edit-lesson-dialog";

// ─── Content type config ────────────────────────────────────────────────────

const CONTENT_TYPES = [
  {
    type: "video",
    label: "Video bài giảng",
    desc: "Upload hoặc dán link video",
    icon: Play,
    color: "text-blue-600 dark:text-blue-400",
    bg: "bg-blue-50 dark:bg-blue-500/10",
    border: "border-blue-200 dark:border-blue-500/30",
  },
  {
    type: "livestream",
    label: "Buổi học trực tiếp",
    desc: "Lên lịch livestream",
    icon: Radio,
    color: "text-rose-600 dark:text-rose-400",
    bg: "bg-rose-50 dark:bg-rose-500/10",
    border: "border-rose-200 dark:border-rose-500/30",
  },
  {
    type: "exercise",
    label: "Bài tập code",
    desc: "Thực hành lập trình",
    icon: Code,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-500/10",
    border: "border-amber-200 dark:border-amber-500/30",
  },
  {
    type: "article",
    label: "Bài viết",
    desc: "Bài đọc có định dạng",
    icon: BookOpen,
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-50 dark:bg-emerald-500/10",
    border: "border-emerald-200 dark:border-emerald-500/30",
  },
  {
    type: "quiz",
    label: "Trắc nghiệm",
    desc: "Bài kiểm tra trắc nghiệm",
    icon: FileQuestion,
    color: "text-violet-600 dark:text-violet-400",
    bg: "bg-violet-50 dark:bg-violet-500/10",
    border: "border-violet-200 dark:border-violet-500/30",
  },
];

function getContentConfig(type: string) {
  return CONTENT_TYPES.find((c) => c.type === type) ?? CONTENT_TYPES[0];
}

// ─── Sortable Section ───────────────────────────────────────────────────────

function SortableSectionCard({
  section,
  courseId,
  onAddLesson,
  onDeleteSection,
  onOpenAddModal,
  onEditContent,
  onViewVideo,
  readOnly = false,
}: {
  section: Section;
  courseId: string;
  onAddLesson: (sectionId: string) => void;
  onDeleteSection: (sectionId: string) => void;
  onOpenAddModal?: (lessonId: string) => void;
  onEditContent?: (content: LessonContent) => void;
  onViewVideo?: (content: LessonContent) => void;
  /** Q5 (QA vòng 2): khoá đang chờ duyệt — ẩn mọi nút thêm/xoá/sửa/kéo thả, chỉ xem. */
  readOnly?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
    disabled: readOnly,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  // QA-B-11: trước đây MỖI chương gọi GET /sections/:id/lessons (N+1, kèm toàn bộ contents) nên trang chỉ có
  // spinner hơn 30 giây. GET /courses/:id/sections đã trả sẵn `lessons[]` (sắp theo display_order), dùng luôn nó;
  // nội dung từng bài vẫn tải riêng khi mở bài (SortableLessonRow).
  const lessons = section.lessons ?? [];
  const reorderLessons = useReorderLessons(courseId, section.id);
  const deleteLesson = useDeleteLesson(courseId, section.id);
  const queryClient = useQueryClient();
  const [editingSection, setEditingSection] = useState(false);
  // Số bài của cả khoá (nút "Gửi duyệt", D2) đếm từ danh sách chương — xoá bài phải làm mới nó.
  const refreshSections = () => queryClient.invalidateQueries({ queryKey: sectionKeys.byCourse(courseId) });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleLessonDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = lessons.findIndex((l) => l.id === active.id);
    const newIndex = lessons.findIndex((l) => l.id === over.id);
    const reordered = arrayMove(lessons, oldIndex, newIndex);
    reorderLessons.mutate(reordered.map((l, i) => ({ id: l.id, display_order: i })));
  };

  return (
    <div ref={setNodeRef} style={style} className={cn(isDragging && "opacity-50")}>
      <Card>
        <CardContent className="p-0">
          {/* Section header */}
          <div className="flex items-center gap-2 px-4 py-3 border-b bg-muted/50">
            {!readOnly && (
              <Button {...attributes} {...listeners} variant="ghost" aria-label="Kéo để sắp xếp chương" className="h-auto w-auto cursor-grab active:cursor-grabbing p-1 -ml-1 text-muted-foreground hover:bg-transparent hover:text-muted-foreground">
                <GripVertical className="w-4 h-4" />
              </Button>
            )}
            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-sm">{section.title}</h3>
              {section.description && (
                <p className="text-xs text-muted-foreground truncate">{section.description}</p>
              )}
            </div>
            <span className="text-xs text-muted-foreground">{lessons.length} bài</span>
            {!readOnly && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground"
                aria-label="Sửa chương"
                onClick={() => setEditingSection(true)}
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
            )}
            {!readOnly && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-red-500"
                aria-label="Xoá chương"
                onClick={() => onDeleteSection(section.id)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          {editingSection && (
            <EditSectionDialog courseId={courseId} section={section} onClose={() => setEditingSection(false)} />
          )}

          {/* Lessons list */}
          <div className="px-4 py-2">
            {lessons.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                {readOnly ? "Chưa có bài học." : "Chưa có bài học. Nhấn nút bên dưới để thêm."}
              </p>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleLessonDragEnd}>
                <SortableContext items={lessons.map((l) => l.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-1">
                    {lessons.map((lesson, idx) => (
                      <SortableLessonRow
                        key={lesson.id}
                        lesson={lesson}
                        index={idx}
                        courseId={courseId}
                        onDelete={() => deleteLesson.mutate(lesson.id, { onSuccess: refreshSections })}
                        onOpenAddModal={onOpenAddModal}
                        onEditContent={onEditContent}
                        onViewVideo={onViewVideo}
                        readOnly={readOnly}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* Add lesson button */}
          {!readOnly && (
            <div className="px-4 pb-3">
              <Button
                variant="ghost"
                onClick={() => onAddLesson(section.id)}
                className="h-auto w-full gap-1 border border-dashed py-2 text-sm font-normal text-muted-foreground hover:border-primary-300 hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400 dark:hover:border-primary-500/30"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm bài học
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Sortable Lesson Row (expandable — shows contents inside) ────────────────

// Q8-T08: nút kéo/xoá chỉ hiện khi rê chuột nên trên màn cảm ứng (không có hover) và khi tab bằng bàn phím chúng vô hình.
// Hiện khi rê chuột, khi focus bàn phím, và luôn hiện trên thiết bị không hover; mục tiêu chạm >= 36px trên màn cảm ứng.
const ROW_CONTROL_REVEAL = "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100";
const ROW_CONTROL_TOUCH_TARGET = "[@media(pointer:coarse)]:p-3";

function SortableLessonRow({
  lesson,
  index,
  courseId,
  onDelete,
  onOpenAddModal,
  onEditContent,
  onViewVideo,
  readOnly = false,
}: {
  lesson: Lesson;
  index: number;
  courseId: string;
  onDelete: () => void;
  onOpenAddModal?: (lessonId: string) => void;
  onEditContent?: (content: LessonContent) => void;
  onViewVideo?: (content: LessonContent) => void;
  readOnly?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: lesson.id,
    disabled: readOnly,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);

  return (
    <div ref={setNodeRef} style={style} className={cn(isDragging && "opacity-50")}>
      {/* Lesson header row */}
      <div className="flex items-center gap-2 rounded-lg px-2 py-2 group hover:bg-muted/50 transition-colors">
        {!readOnly && (
          <Button {...attributes} {...listeners} variant="ghost" aria-label="Kéo để sắp xếp bài học" className={cn("h-auto w-auto cursor-grab active:cursor-grabbing rounded p-0.5 text-gray-300 hover:bg-transparent hover:text-gray-500 transition-opacity", ROW_CONTROL_REVEAL, ROW_CONTROL_TOUCH_TARGET)}>
            <GripVertical className="w-3.5 h-3.5" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={() => setExpanded(!expanded)}
          aria-label={expanded ? "Thu gọn bài học" : "Mở rộng bài học"}
          aria-expanded={expanded}
          className="h-auto w-auto rounded p-0.5 text-gray-400 hover:bg-transparent hover:text-gray-600"
        >
          <ChevronRight className={cn("w-3.5 h-3.5 transition-transform", expanded && "rotate-90")} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setExpanded(!expanded)}
          className="h-auto min-w-0 flex-1 flex-col items-stretch justify-start whitespace-normal rounded-none p-0 text-left text-sm font-normal hover:bg-transparent"
        >
          <p className="text-sm font-medium truncate">{lesson.title}</p>
          <p className="text-xs text-muted-foreground">
            {lesson.duration_minutes ? `${lesson.duration_minutes} phút` : "Bài học"}
            {lesson.is_mandatory === false && " · Tuỳ chọn"}
          </p>
        </Button>
        {lesson.is_preview && (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 shrink-0">Xem thử</Badge>
        )}
        {!readOnly && (
          <Button
            variant="ghost"
            onClick={() => setEditing(true)}
            aria-label="Sửa bài học"
            className={cn("h-auto w-auto rounded p-1 text-gray-300 hover:bg-transparent hover:text-gray-600 transition-all", ROW_CONTROL_REVEAL, ROW_CONTROL_TOUCH_TARGET)}
          >
            <Pencil className="w-3.5 h-3.5" />
          </Button>
        )}
        {!readOnly && (
          <Button
            variant="ghost"
            onClick={onDelete}
            aria-label="Xoá bài học"
            className={cn("h-auto w-auto rounded p-1 text-gray-300 hover:bg-transparent hover:text-red-500 transition-all", ROW_CONTROL_REVEAL, ROW_CONTROL_TOUCH_TARGET)}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>

      {editing && <EditLessonDialog courseId={courseId} lesson={lesson} onClose={() => setEditing(false)} />}

      {/* Expanded: show contents */}
      {expanded && (
        <LessonContentsPanel
          lessonId={lesson.id}
          onOpenAddModal={onOpenAddModal}
          onEditContent={onEditContent}
          onViewVideo={onViewVideo}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}

// ─── Quiz icon helpers ──────────────────────────────────────────────────────

import { FileQuestion, FileCode2, FileText as DocIcon, Clock } from "lucide-react";
import { PageHeaderSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";

const QUIZ_TRIGGER_LABELS: Record<string, string> = {
  scheduled: "Trắc nghiệm",
  video_checkpoint: "Quiz tại timeline",
  ai_triggered: "AI Quiz",
  manual: "Quiz thủ công",
};

// ─── Lesson Contents Panel (inside expanded lesson) ─────────────────────────

function LessonContentsPanel({
  lessonId,
  onOpenAddModal,
  onEditContent,
  onViewVideo,
  readOnly = false,
}: {
  lessonId: string;
  onOpenAddModal?: (lessonId: string) => void;
  onEditContent?: (content: LessonContent) => void;
  onViewVideo?: (content: LessonContent) => void;
  readOnly?: boolean;
}) {
  const { data: contentsRaw, isLoading } = useLessonContents(lessonId);
  const contents: LessonContent[] = Array.isArray(contentsRaw) ? contentsRaw : [];
  const deleteContent = useDeleteLessonContent(lessonId);
  // Bài code đang mở danh sách bài nộp của học viên (null = đóng).
  const [submissionsFor, setSubmissionsFor] = useState<LessonContent | null>(null);
  const [contentToDelete, setContentToDelete] = useState<LessonContent | null>(null);

  return (
    <div className="ml-10 mr-2 mb-2 border-l-2 border-border pl-4">
      {isLoading ? (
        <div className="py-2 text-xs text-muted-foreground flex items-center gap-1">
          <Loader2 className="w-3 h-3 animate-spin" /> Tải nội dung...
        </div>
      ) : (
        <>
          {/* ── Existing contents ── */}
          {contents.length > 0 && (
            <div className="space-y-0.5 py-1">
              {contents.map((c) => {
                const cfg = getContentConfig(c.type);
                const Icon = cfg.icon;
                // M-6: hàng livestream mở theo `livestream_session_id` (id PHIÊN),
                // không phải `c.id` (id lesson_content) — hai id khác nhau nên
                // `/rooms/${c.id}` luôn join hỏng. `null` = phiên chưa sẵn sàng
                // → hàng không bấm được, xem `resolveLivestreamRoomHref`.
                const livestreamHref =
                  c.type === "livestream" ? resolveLivestreamRoomHref(c) : null;
                const handleViewContent = () => {
                  if (c.type === "video") {
                    // Open video in preview modal or new tab
                    if (c.video_url) {
                      // If it's a relative API URL, construct full URL
                      let fullUrl = c.video_url;
                      if (c.video_url.startsWith("/api/")) {
                        fullUrl = `${process.env.NEXT_PUBLIC_API_URL?.replace("/api/v1", "")}${c.video_url}`;
                      }
                      // For YouTube/Vimeo URLs, open directly
                      if (c.video_url.includes("youtube") || c.video_url.includes("vimeo") || c.video_url.includes("http")) {
                        window.open(c.video_url, "_blank");
                      } else {
                        // For uploaded videos, open video preview
                        onViewVideo?.(c);
                      }
                    } else {
                      toast.info("Video chưa được upload hoặc đang xử lý");
                    }
                  } else if (c.type === "livestream") {
                    if (livestreamHref) {
                      window.open(livestreamHref, "_blank");
                    }
                  } else if (c.type === "exercise" && c.exercise_id) {
                    // Web không có trang /exercises/:id (mở tab mới ra 404); giảng viên xem bài nộp của học viên.
                    setSubmissionsFor(c);
                  }
                };
                return (
                  <div key={c.id} className="flex items-center gap-2 py-1.5 group/content hover:bg-muted/50 rounded-lg px-1 -mx-1 transition-colors">
                    <div className={cn("w-5 h-5 rounded flex items-center justify-center shrink-0", cfg.bg, cfg.color)}>
                      <Icon className="w-3 h-3" />
                    </div>
                    {/*
                      M-6: phiên live chưa sẵn sàng (`livestream_session_id` null)
                      → vô hiệu hoá hàng thay vì mở sai phòng. Không dùng `c.id`.
                    */}
                    <Button
                      variant="ghost"
                      onClick={handleViewContent}
                      disabled={c.type === "livestream" && !livestreamHref}
                      title={
                        c.type === "livestream" && !livestreamHref
                          ? LIVESTREAM_NOT_READY_HINT
                          : undefined
                      }
                      className="h-auto min-w-0 flex-1 flex-col items-stretch justify-start whitespace-normal rounded-none p-0 text-left font-normal hover:bg-transparent disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <p className="text-xs font-medium truncate hover:text-primary-600 dark:hover:text-primary-400">{c.title}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {cfg.label}
                        {/* Q4-T21: video 3:33 từng hiện "4 phút" (làm tròn); hiện đúng phút:giây. */}
                        {c.duration ? ` · ${formatLessonDuration(c.duration)}` : ""}
                      </p>
                    </Button>
                    <div className="flex items-center gap-1 opacity-0 group-hover/content:opacity-100 transition-all">
                      {(c.type === "video" && c.video_url) && (
                        <Button
                          variant="ghost"
                          onClick={handleViewContent}
                          className="h-auto w-auto rounded p-0.5 text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400"
                          title="Xem video"
                          aria-label={`Xem video: ${c.title}`}
                        >
                          <Eye className="w-3 h-3" />
                        </Button>
                      )}
                      {c.type === "exercise" && c.exercise_id && (
                        <Button
                          variant="ghost"
                          onClick={() => setSubmissionsFor(c)}
                          className="h-auto w-auto rounded p-0.5 text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400"
                          title="Bài nộp của học viên"
                          aria-label={`Bài nộp của học viên: ${c.title}`}
                        >
                          <ClipboardList className="w-3 h-3" />
                        </Button>
                      )}
                      {!readOnly && (
                        <>
                          {c.type === "quiz" && c.quiz_id && (
                            <QuizDuplicateButton lessonId={lessonId} quizId={c.quiz_id} isMandatory={c.is_mandatory} />
                          )}
                          <Button
                            variant="ghost"
                            onClick={() => onEditContent?.(c)}
                            className="h-auto w-auto rounded p-0.5 text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400"
                            title="Chỉnh sửa"
                            aria-label={`Chỉnh sửa: ${c.title}`}
                          >
                            <Pencil className="w-3 h-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => setContentToDelete(c)}
                            className="h-auto w-auto rounded p-0.5 text-gray-300 hover:bg-transparent hover:text-red-500"
                            title="Xoá"
                            aria-label={`Xoá: ${c.title}`}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {contents.length === 0 && (
            <p className="py-2 text-xs text-muted-foreground">Chưa có nội dung.</p>
          )}

          {/* ── Add button ── */}
          {!readOnly && (
            <Button
              variant="ghost"
              onClick={() => onOpenAddModal?.(lessonId)}
              className="h-auto w-full gap-1.5 rounded-lg border border-dashed border-primary-200 py-2 text-[11px] font-medium text-primary-600 hover:bg-primary-50 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300 dark:border-primary-500/30 dark:hover:bg-primary-500/10"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm nội dung
            </Button>
          )}
        </>
      )}
      {submissionsFor?.exercise_id && (
        <ExerciseSubmissionsPanel
          exerciseId={submissionsFor.exercise_id}
          exerciseTitle={submissionsFor.title}
          open
          onOpenChange={(open) => !open && setSubmissionsFor(null)}
        />
      )}
      <DeleteLessonContentDialog
        content={contentToDelete}
        pending={deleteContent.isPending}
        onCancel={() => setContentToDelete(null)}
        onConfirm={(content) => deleteContent.mutate(content.id, { onSettled: () => setContentToDelete(null) })}
      />
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const courseId = params.id;
  const queryClient = useQueryClient();

  const { data: course, isLoading: courseLoading, isError: courseError, error: courseErrorValue, refetch: refetchCourse } = useCourse(courseId);
  // Id không phải UUID thì backend trả 400 cho cả /sections lẫn /courses/:id. Request khoá học vẫn chạy (nó quyết
  // định trang "Không tìm thấy"); sections thì chặn bằng id rỗng (`enabled: !!courseId` của hook).
  const { data: sectionsRaw = [], isLoading: sectionsLoading } = useSections(isUuid(courseId) ? courseId : "");
  const sections = Array.isArray(sectionsRaw) ? sectionsRaw : [];
  const createSection = useCreateSection(courseId);
  const reorderSections = useReorderSections(courseId);
  const deleteSection = useDeleteSection(courseId);

  // Dialogs
  const [sectionDialog, setSectionDialog] = useState(false);
  const [lessonDialog, setLessonDialog] = useState<string | null>(null); // sectionId or null
  const [classDialog, setClassDialog] = useState(false);

  // Add content modal
  const [addContentModal, setAddContentModal] = useState(false);
  const [currentLessonId, setCurrentLessonId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | undefined>(undefined);
  const [uploadStatus, setUploadStatus] = useState<string | undefined>(undefined);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | undefined>(undefined);

  // Edit content modal
  const [editContentModal, setEditContentModal] = useState(false);
  const [editingContent, setEditingContent] = useState<LessonContent | null>(null);

  // Video preview modal
  const [videoPreviewModal, setVideoPreviewModal] = useState(false);
  const [previewingVideo, setPreviewingVideo] = useState<LessonContent | null>(null);

  // Live session mutation
  const createLiveSession = useCreateLiveSession();

  // Chặn sớm khi chưa đăng nhập. KHÔNG còn dùng để gửi `host_id`: backend tự lấy
  // host từ access token (`LivestreamHandler.Create`), `CreateLivestreamDTO` đã
  // bỏ hẳn field đó (M-5). Nếu token thiếu, API trả 401 và `onError` của mutation
  // đã báo lỗi thật; guard này chỉ để khỏi gọi API chắc chắn hỏng.
  const teacherId = useAuthStore((s) => s.user?.id);
  // Review đối kháng web PR #27: cờ isOwner bên dưới trước đây KHÔNG có nhánh admin — dù
  // RoleGuard ở layout (teacher) hiện chỉ cho "TEACHER" vào, backend đã có sẵn quy ước
  // isAdmin-bypass ở mọi endpoint quản lý khoá (`isAdminActor`, `course_handler.go`); trang
  // quản lý này nên nhất quán, phòng khi chính sách RoleGuard sau này mở cho SYSTEM_ADMIN.
  const activeRole = useAuthStore((s) => s.activeRole);
  const isAdmin = activeRole === "SYSTEM_ADMIN";

  // Danh sách lớp của khoá — chỉ tải khi modal thêm nội dung đang mở (ô chọn lớp
  // của buổi live cần), tránh thêm request cho mọi lần vào trang.
  //
  // M-2: phải truyền cả `isLoading`/`isError` xuống modal. Trước đây chỉ lấy
  // `data`, nên 3 trạng thái khác hẳn nhau (đang tải / lỗi / khoá chưa có lớp)
  // đều ra `[]` → nút gửi xám im lặng, không một chữ giải thích.
  const {
    data: allCourseClasses = [],
    isLoading: classesLoading,
    isError: classesError,
    refetch: refetchClasses,
  } = useClasses(courseId, { enabled: addContentModal });
  // Lớp lưu trữ chỉ đọc: không cho chọn làm lớp của buổi live mới.
  const courseClasses = useMemo(() => selectableClasses(allCourseClasses), [allCourseClasses]);

  // Section form
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionDesc, setSectionDesc] = useState("");

  // Lesson form
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonDesc, setLessonDesc] = useState("");
  const [lessonDuration, setLessonDuration] = useState("");
  // Q7-T01 (C12): số phút nguyên 0..1440; sai thì báo ngay dưới ô và khoá nút tạo.
  const lessonMinutes = parseLessonMinutes(lessonDuration);
  const [lessonPreview, setLessonPreview] = useState(false);
  const [lessonMandatory, setLessonMandatory] = useState(true);

  // Sensors for section drag
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // Create lesson hook (needs current sectionId)
  const createLessonMutation = useCreateLesson(courseId, lessonDialog ?? "");

  // QA-B-03: đang gửi HOẶC đang đối chiếu sau timeout thì khoá nút và không cho đóng hộp thoại — đóng
  // rồi mở lại để bấm lần nữa chính là đường tạo ra bản trùng.
  const [reconcilingCreate, setReconcilingCreate] = useState(false);
  const sectionBusy = createSection.isPending || reconcilingCreate;
  const lessonBusy = createLessonMutation.isPending || reconcilingCreate;

  /**
   * Request tạo bị timeout/mất mạng: server có thể đã tạo xong (QA-B-03, created_at có thật). Tải lại
   * danh sách từ server, so số mục cùng tiêu đề trước/sau. Thấy thêm → coi là thành công; chưa thấy →
   * báo "chưa rõ kết quả" (không báo thất bại), giữ hộp thoại để người dùng tự quyết.
   */
  const sectionsKey = sectionKeys.byCourse(courseId);
  /** Số mục cùng tiêu đề trong cache danh sách chương: cả chương (sectionId null) hoặc bài của một chương. */
  const countCached = (title: string, sectionId: string | null) => {
    const cached = queryClient.getQueryData(sectionsKey);
    if (!sectionId) return countByTitle(cached, title);
    const section = Array.isArray(cached) ? (cached as Section[]).find((s) => s.id === sectionId) : undefined;
    return countByTitle(section?.lessons, title);
  };

  const confirmCreatedAfterTimeout = async (title: string, sectionId: string | null, before: number, action: string) => {
    setReconcilingCreate(true);
    try {
      const result = await reconcileUncertainOutcome(async () => {
        await queryClient.refetchQueries({ queryKey: sectionsKey, exact: true });
        return countCached(title, sectionId) > before;
      });
      if (result === "unconfirmed") {
        toast.warning(UNCERTAIN_OUTCOME_TITLE, { description: uncertainOutcomeDescription(action), duration: 10_000 });
      }
      return result === "confirmed";
    } finally {
      setReconcilingCreate(false);
    }
  };

  // Handlers
  const handleCreateSection = async () => {
    const title = sectionTitle.trim();
    if (!title || sectionBusy) return;
    const before = countCached(title, null);
    try {
      await createSection.mutateAsync({ title, description: sectionDesc.trim() || undefined });
    } catch (error) {
      // Lỗi dứt khoát đã được hook báo; chỉ trường hợp chưa rõ kết quả mới cần đối chiếu.
      if (!isUncertainOutcomeError(error)) return;
      if (!(await confirmCreatedAfterTimeout(title, null, before, "tạo chương"))) return;
      toast.success("Đã tạo chương", { description: "Máy chủ phản hồi chậm nhưng chương đã được lưu." });
    }
    setSectionTitle("");
    setSectionDesc("");
    setSectionDialog(false);
  };

  const handleCreateLesson = async () => {
    const title = lessonTitle.trim();
    if (!lessonDialog || !title || lessonBusy || lessonMinutes.kind === "invalid") return;
    const sectionId = lessonDialog;
    const before = countCached(title, sectionId);
    try {
      await createLessonMutation.mutateAsync({
        title,
        description: lessonDesc.trim() || undefined,
        duration_minutes: lessonMinutes.kind === "valid" ? lessonMinutes.minutes : undefined,
        is_preview: lessonPreview,
        is_mandatory: lessonMandatory,
      });
    } catch (error) {
      // Trước đây lỗi ở đây không được bắt (dev overlay "1 error", QA-B-03). Lỗi dứt khoát đã có
      // toast của hook; chưa rõ kết quả thì đối chiếu với server.
      if (!isUncertainOutcomeError(error)) return;
      if (!(await confirmCreatedAfterTimeout(title, sectionId, before, "tạo bài học"))) return;
      toast.success("Đã tạo bài học", { description: "Máy chủ phản hồi chậm nhưng bài học đã được lưu." });
    }
    // D2: số bài của khoá (bật nút "Gửi duyệt") đếm từ danh sách chương — làm mới sau khi thêm bài.
    queryClient.invalidateQueries({ queryKey: sectionKeys.byCourse(courseId) });
    setLessonTitle("");
    setLessonDesc("");
    setLessonDuration("");
    setLessonPreview(false);
    setLessonMandatory(true);
    setLessonDialog(null);
  };

  const handleSectionDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = sections.findIndex((s) => s.id === active.id);
    const newIndex = sections.findIndex((s) => s.id === over.id);
    const reordered = arrayMove(sections, oldIndex, newIndex);
    reorderSections.mutate(reordered.map((s, i) => ({ id: s.id, display_order: i })));
  };

  const handleDeleteSection = (sectionId: string) => {
    if (confirm("Xoá chương này và tất cả bài học bên trong?")) {
      deleteSection.mutate(sectionId);
    }
  };

  // Open add content modal for specific lesson
  const openAddContentModal = (lessonId: string) => {
    setCurrentLessonId(lessonId);
    setUploadedVideoUrl(undefined);
    setUploadProgress(undefined);
    setUploadStatus(undefined);
    setAddContentModal(true);
  };

  // Q4-T09: nút "Huỷ tải lên" gọi abort() trên controller của lượt upload đang chạy.
  const uploadAbortRef = useRef<AbortController | null>(null);
  const handleCancelUpload = () => uploadAbortRef.current?.abort();

  // Handle video file selection - start upload immediately
  const handleVideoFileSelect = async (file: File) => {
    if (!currentLessonId) return;

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    const { signal } = controller;
    let uploadId: string | undefined;
    setIsUploading(true);
    setUploadProgress(0);
    setUploadStatus("Đang khởi tạo upload...");

    try {
      const { videoUploadService } = await import("@/services/video-upload.service");

      const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB chunks
      const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

      setUploadStatus("Đang kết nối server...");
      const uploadInit = await videoUploadService.initUpload({
        resource_id: currentLessonId,
        resource_type: "lesson_content",
        original_file_name: file.name,
        content_type: file.type,
        file_size: file.size,
        chunk_size: CHUNK_SIZE,
      });
      uploadId = uploadInit.upload_id;

      // Upload chunks with progress tracking
      for (let chunkNum = 0; chunkNum < totalChunks; chunkNum++) {
        const start = chunkNum * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const chunk = file.slice(start, end);
        throwIfUploadCancelled(signal);

        const progress = Math.round(((chunkNum + 0.5) / totalChunks) * 100);
        setUploadProgress(progress);
        setUploadStatus(`Đang upload phần ${chunkNum + 1}/${totalChunks}...`);

        const presignedUrls = await videoUploadService.getPresignedUrls({
          upload_id: uploadInit.upload_id,
          chunk_numbers: [chunkNum + 1],
        });

        const presignedUrl = presignedUrls[0];
        if (!presignedUrl?.url) {
          console.error("Invalid presigned URL:", presignedUrls);
          throw new Error("Không lấy được presigned URL");
        }

        const etag = await putVideoChunk(presignedUrl.url, chunk, chunkNum + 1, { signal });
        await videoUploadService.chunkComplete({
          upload_id: uploadInit.upload_id,
          chunk_number: chunkNum + 1,
          etag,
          size: chunk.size,
        });

        setUploadProgress(Math.round(((chunkNum + 1) / totalChunks) * 100));
      }

      throwIfUploadCancelled(signal);
      setUploadStatus("Đang hoàn tất...");
      await videoUploadService.completeUpload(uploadInit.upload_id);

      // Store the HLS URL
      const videoUrl = `/api/hls/${uploadInit.upload_id}/master.m3u8`;
      setUploadedVideoUrl(videoUrl);
      setUploadProgress(100);
      setUploadStatus("Upload thành công!");
      toast.success("Upload video thành công!");
    } catch (err) {
      if (err instanceof VideoUploadCancelledError) {
        // Gỡ phiên upload dở trên server; lỗi gỡ chỉ ghi log, giảng viên đã chủ động huỷ.
        if (uploadId) {
          const { videoUploadService } = await import("@/services/video-upload.service");
          videoUploadService.cancelUpload(uploadId, "user_cancelled").catch((e) => console.error("Cancel upload error:", e));
        }
        toast.info(err.message);
        setUploadProgress(undefined);
        setUploadStatus(err.message);
        return;
      }
      console.error("Upload error:", err);
      const errorMsg = videoUploadErrorMessage(err);
      toast.error(errorMsg);
      setUploadProgress(undefined);
      setUploadStatus(`Lỗi: ${errorMsg}`);
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null;
      setIsUploading(false);
    }
  };

  // Handle content creation from modal
  // Trả `true` khi đã lưu xong (modal đóng); `false`/`{ error }` khi thất bại — modal GIỮ NGUYÊN dữ
  // liệu giáo viên đã nhập để sửa rồi gửi lại (QA 261008 T4). Không ném: mọi lỗi đã được báo bằng
  // toast (+ dòng lỗi trong modal khi trả `{ error }`).
  const handleAddContent = async (data: ContentData): Promise<ContentSubmitResult> => {
    // Việc đã tạo xong trước khi một bước sau lỗi — gỡ lại để bấm "lưu" lần nữa không nhân đôi nội dung.
    const undoStack: Array<() => Promise<unknown>> = [];
    // T5: toast thành công CHỈ bật một lần, sau khi mọi bước (kể cả làm mới danh sách) đã xong; lỗi chỉ
    // bật ở `catch`. Bật ngay trong từng nhánh khiến một lỗi ở bước sau cho ra hai toast mâu thuẫn.
    let successMessage: string | null = null;
    try {
      const { lessonContentService } = await import("@/services/lesson-content.service");

      if (data.type === "video") {
        // Video URL is already set (either from upload or manual URL input)
        const videoUrl = data.videoUrl || "";

        if (!videoUrl) {
          toast.error("Vui lòng upload video hoặc nhập URL");
          return false;
        }

        const createdVideo = await lessonContentService.createContent(currentLessonId || "", {
          type: "video",
          title: data.title,
          video_url: videoUrl,
          is_mandatory: true,
          /*
            C-6: `data.duration` VẮNG MẶT khi giáo viên để trống ô thời lượng —
            spread có điều kiện giữ nguyên tính vắng mặt đó, không biến nó thành `0`
            (backend đọc `0` là "chưa biết").
          */
          ...(data.duration !== undefined ? { duration: data.duration } : {}),
        });
        if (createdVideo?.id) {
          undoStack.push(() => lessonContentService.deleteContent(currentLessonId || "", createdVideo.id));
        }
        // Handle quiz questions if any
        if (data.quizQuestions.length > 0) {
          const { quizService } = await import("@/services/quiz.service");
          const quiz = await quizService.create({
            lesson_id: currentLessonId || "",
            title: `Quiz - ${data.title}`,
            time_limit_minutes: 5,
            pass_percentage: DEFAULT_QUIZ_PASS_PERCENTAGE,
            trigger_type: "scheduled",
            max_attempts: DEFAULT_QUIZ_MAX_ATTEMPTS,
          });
          undoStack.push(() => quizService.delete(quiz.id));
          for (let i = 0; i < data.quizQuestions.length; i++) {
            const q = data.quizQuestions[i];
            await quizService.createQuestion(quiz.id, {
              question_text: q.question,
              question_type: "single_choice",
              explanation: q.explanation?.trim() || undefined,
              points: 10,
              display_order: i,
              answers: q.options.map((o, idx) => ({
                answer_text: o.text,
                is_correct: o.id === q.correctId,
                display_order: idx,
              })),
            });
          }
        }
        successMessage = "Đã thêm video";
      } else if (data.type === "livestream") {
        // Phase 0 vòng 3 (M-1): buổi live tạo từ TRONG một bài học phải xuất hiện
        // trong danh sách nội dung của bài học đó — đi đúng đường nhánh video
        // đang dùng: tạo `lesson_content` type `livestream` trước, lấy id rồi
        // truyền vào `lesson_content_id` của `POST /livestream`.
        //
        // `class_id` là bắt buộc ở backend; modal đã chặn khi không xác định được
        // lớp (`data.classId === null`) và nói rõ lý do, nên ở đây chỉ cần thoát.
        if (!teacherId) {
          toast.error("Không xác định được giáo viên đang đăng nhập");
          return false;
        }
        if (!data.classId) return false;

        const result = await submitLivestreamContent(
          data,
          {
            courseId,
            classId: data.classId,
            // `currentLessonId` là id **lesson** — chỉ dùng để tạo lesson_content,
            // không bao giờ truyền thẳng vào `lesson_content_id`.
            lessonId: currentLessonId,
          },
          {
            createLessonContent: (dto) =>
              lessonContentService.createContent(currentLessonId || "", dto),
            createSession: (dto) => createLiveSession.mutateAsync(dto),
            deleteLessonContent: (contentId) =>
              lessonContentService.deleteContent(currentLessonId || "", contentId),
          }
        );

        // M-4: lỗi API thật đã được `useCreateLiveSession.onError` toast kèm
        // message; ở đây không báo thêm toast chung chung nữa.
        if (!result.created) return false;

        // Buổi live nằm trong bài học thì danh sách nội dung phải thấy nó ngay.
        if (result.lessonContentId && currentLessonId) {
          queryClient.invalidateQueries({ queryKey: lessonContentKeys.contents(currentLessonId) });
        }
      } else if (data.type === "article") {
        // Contract C1: nội dung là HTML Tiptap; backend từ chối rỗng/quá 200000 ký tự (form đã chặn trước).
        await lessonContentService.createContent(currentLessonId || "", {
          type: "article",
          title: data.title,
          article_body: data.articleBody,
          is_mandatory: true,
        });
        successMessage = "Đã thêm bài viết";
      } else if (data.type === "exercise") {
        if (data.exerciseType === "quiz" && data.quizQuestions) {
          const { quizService } = await import("@/services/quiz.service");
          const quiz = await quizService.create({
            lesson_id: currentLessonId || "",
            title: data.title,
            time_limit_minutes: Math.floor((data.timeLimit || 300) / 60),
            // Q2-04: giá trị giảng viên nhập trong modal; mặc định chỉ khi payload không mang (kiểu optional vì
            // ExerciseContentData dùng chung cho code/tự luận).
            pass_percentage: data.passPercentage ?? DEFAULT_QUIZ_PASS_PERCENTAGE,
            trigger_type: "scheduled",
            max_attempts: data.maxAttempts ?? DEFAULT_QUIZ_MAX_ATTEMPTS,
          });
          undoStack.push(() => quizService.delete(quiz.id));
          for (let i = 0; i < data.quizQuestions.length; i++) {
            const q = data.quizQuestions[i];
            await quizService.createQuestion(quiz.id, {
              question_text: q.question,
              question_type: "single_choice",
              explanation: q.explanation?.trim() || undefined,
              points: 10,
              display_order: i,
              answers: q.options.map((o, idx) => ({
                answer_text: o.text,
                is_correct: o.id === q.correctId,
                display_order: idx,
              })),
            });
          }
          // T2: quiz + câu hỏi đã lưu thì phải có hàng lesson_content trỏ tới nó, nếu không bài vẫn
          // "Chưa có nội dung". Lỗi ở đây ném ra `catch` -> undoStack xoá quiz vừa tạo (bấm lưu lại không
          // nhân đôi quiz mồ côi).
          const quizContent = await lessonContentService.createContent(currentLessonId || "", {
            type: "quiz",
            title: data.title,
            quiz_id: quiz.id,
            is_mandatory: true,
          });
          if (quizContent?.id) {
            undoStack.push(() => lessonContentService.deleteContent(currentLessonId || "", quizContent.id));
          }
          successMessage = "Đã tạo bài trắc nghiệm";
        } else if (data.exerciseType === "code") {
          // Create exercise first, then link to lesson content
          const { exerciseService } = await import("@/services/exercise.service");
          const exercise = await exerciseService.create({
            title: data.title,
            description: data.description,
            difficulty: "medium",
            language: [data.language || "python"],
            starter_code: data.starterCode,
            ...data.codeLimits,
          });
          undoStack.push(() => exerciseService.delete(exercise.id));
          await exerciseService.importTestCases(exercise.id, (data.testCases ?? []).map((test, index) => ({
            input: test.input, expected_output: test.output, is_hidden: test.hidden, display_order: index + 1,
          })));
          const content = await lessonContentService.createContent(currentLessonId || "", {
            type: "exercise",
            title: data.title,
            exercise_id: exercise.id,
            is_mandatory: true,
          });
          if (content?.id) undoStack.push(() => lessonContentService.deleteContent(currentLessonId || "", content.id));
          successMessage = "Đã tạo bài tập code";
        } else {
          // Essay exercise - create exercise first
          const { exerciseService } = await import("@/services/exercise.service");
          const exercise = await exerciseService.create({
            title: data.title,
            description: data.description,
            // Bài tự luận không có ngôn ngữ lập trình. Backend bắt buộc trường `language` phải có mặt (thiếu = 400
            // "language required"); danh sách rỗng = không giới hạn ngôn ngữ.
            language: [],
          });
          await lessonContentService.createContent(currentLessonId || "", {
            type: "exercise",
            title: data.title,
            exercise_id: exercise.id,
            is_mandatory: true,
          });
          successMessage = "Đã tạo bài tự luận";
        }
      }

      // B-04: video/bài tập/trắc nghiệm đều gọi service trực tiếp (không qua hook có invalidate),
      // nên danh sách nội dung của bài vẫn giữ cache cũ "Chưa có nội dung" tới khi tải lại trang.
      // Làm mới ở một chỗ chung cho mọi nhánh thay vì rải invalidate vào từng nhánh.
      if (currentLessonId) {
        await queryClient.invalidateQueries({ queryKey: lessonContentKeys.contents(currentLessonId) });
      }

      if (successMessage) toast.success(successMessage);
      setAddContentModal(false);
      setCurrentLessonId(null);
      return true;
    } catch (err) {
      // Gỡ phần đã tạo dở (best-effort, thứ tự ngược) rồi báo đúng lý do của backend thay vì câu chung.
      for (const undo of undoStack.reverse()) {
        await Promise.resolve().then(undo).catch(() => undefined);
      }
      const message = getErrorMessage(err, "Không thể thêm nội dung");
      toast.error(message);
      return { error: message };
    }
  };

  if (courseLoading || sectionsLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeaderSkeleton />
        <SectionSkeleton kind="list" label="Đang tải khoá học" />
      </div>
    );
  }

  // B-18: khoá không tồn tại (404) trước đây render trang trắng.
  if (courseError && !course && !isResourceUnavailableError(courseErrorValue)) {
    return <ResourceLoadError resourceLabel="khoá học" onRetry={() => refetchCourse()} />;
  }
  if (!course) {
    return <ResourceUnavailable status={unavailableStatus(courseErrorValue)} resourceLabel="khoá học" backHref="/teacher/courses" backLabel="Về Khoá học của tôi" />;
  }

  // P1 QA 260927 teacher: GET /courses/:id (dùng bởi useCourse) là endpoint xem-trước dùng
  // chung cho mọi người dùng đã đăng nhập (kể cả preview bài học đang khoá trước khi mua) —
  // backend CỐ Ý không 403 ở đây (có test giữ hành vi này). "/teacher/*" chỉ giảng viên mới
  // vào được (RoleGuard ở layout), nhưng KHÔNG kiểm ai là CHỦ khoá — teacher2 mở thẳng URL
  // quản lý khoá của teacher1 trước đây thấy ĐẦY ĐỦ giao diện quản lý (nút "Thêm bài học",
  // "Quản lý lớp"...) dù ghi (write) đã bị chặn đúng ở backend (403). Chặn ở đây, tại trang
  // quản lý — nơi DUY NHẤT trong app dùng useCourse() — thay vì nới lỏng contract chung của
  // endpoint xem-trước.
  const isOwner = isAdmin || (!!teacherId && course.instructor_id === teacherId);
  if (!isOwner) {
    return (
      <div className="max-w-md mx-auto mt-16 text-center space-y-4">
        <h1 className="text-lg font-semibold">Không có quyền truy cập</h1>
        <p className="text-sm text-muted-foreground">
          Bạn không phải giảng viên phụ trách khoá học này nên không thể xem trang quản lý.
        </p>
        <Button asChild>
          <Link href="/teacher/courses">Về Khoá học của tôi</Link>
        </Button>
      </div>
    );
  }

  // Q5 (QA vòng 2): khoá đang chờ duyệt bị khoá sửa ở backend (409 COURSE_PENDING_REVIEW) —
  // trang chỉ còn xem; muốn sửa phải "Rút yêu cầu duyệt" ở banner.
  const isLocked = course.status === "pending_review";
  // D2: GET /courses/:id/sections trả kèm lessons của từng chương. Chưa tải xong -> undefined
  // (không khoá nút sớm; backend vẫn chặn khoá rỗng bằng 422 COURSE_EMPTY).
  const lessonCount = sectionsLoading
    ? undefined
    // services/section.service Section chưa khai báo `lessons` dù API có trả (dto.SectionResponseDTO).
    : sections.reduce((total, s) => total + ((s as { lessons?: unknown[] }).lessons?.length ?? 0), 0);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {courseError && <StaleDataNotice resourceLabel="khoá học" onRetry={() => refetchCourse()} />}
      {/* Header */}
      <div className="flex items-start gap-4">
        <Button variant="ghost" size="icon" className="mt-0.5" asChild>
          <Link href="/teacher/courses" aria-label="Quay lại danh sách khoá học">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
        </Button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold truncate">{course.title}</h1>
            <CourseStatusBadge status={course.status} />
            <CourseDeliveryModeBadge mode={course.delivery_mode} />
          </div>
          {course.short_description && (
            <p className="text-sm text-muted-foreground mt-0.5 truncate">{course.short_description}</p>
          )}
        </div>

        {/* Course thumbnail */}
        {course.thumbnail_url && (
          <div className="hidden sm:block w-20 h-12 rounded-lg overflow-hidden bg-muted shrink-0">
            <SafeImage src={course.thumbnail_url} alt="" width={80} height={48} className="object-cover w-full h-full" />
          </div>
        )}
      </div>

      {/* Action bar */}
      <div className="flex gap-2 flex-wrap">
        {/* Phase 3: không còn tự "Xuất bản" — gửi duyệt/banner theo trạng thái duyệt. */}
        <CourseReviewPanel
          courseId={courseId}
          status={course.status}
          rejectionReason={course.rejection_reason}
          lessonCount={lessonCount}
          thumbnailUrl={course.thumbnail_url}
          description={course.description}
        />
        {!isLocked && (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/teacher/courses/${courseId}/edit`} data-testid="edit-course-info">
              <Edit3 className="w-4 h-4 mr-1" /> Sửa thông tin
            </Link>
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => setClassDialog(true)}>
          <Users className="w-4 h-4 mr-1" /> Quản lý lớp
        </Button>
        <Button variant="outline" size="sm" onClick={() => router.push(`/teacher/courses/${courseId}/members`)}>
          <Eye className="w-4 h-4 mr-1" /> Thành viên
        </Button>
        <DeleteDraftCourseButton courseId={courseId} title={course.title} status={course.status} />
      </div>

      <CourseNoActiveClassCallout
        courseId={courseId}
        onOpenClasses={() => setClassDialog(true)}
        deliveryMode={course.delivery_mode}
        intakeSubscriberCount={course.intake_subscriber_count}
      />

      <Tabs defaultValue="content" className="space-y-6">
        <TabsList>
          <TabsTrigger value="content">Nội dung</TabsTrigger>
          <TabsTrigger value="reviews">Đánh giá</TabsTrigger>
        </TabsList>

        <TabsContent value="content" className="space-y-6">
        {/* Sections & Lessons */}
        {sections.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground mb-3">Khoá học chưa có chương nào</p>
              {!isLocked && (
                <Button onClick={() => setSectionDialog(true)}>
                  <Plus className="w-4 h-4 mr-1" /> Thêm chương đầu tiên
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleSectionDragEnd}>
            <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-3">
                {sections.map((section) => (
                  <SortableSectionCard
                    key={section.id}
                    section={section}
                    courseId={courseId}
                    onAddLesson={(sectionId) => {
                      setLessonDialog(sectionId);
                      setLessonTitle("");
                      setLessonDesc("");
                      setLessonDuration("");
                      setLessonPreview(false);
                      setLessonMandatory(true);
                    }}
                    onDeleteSection={handleDeleteSection}
                    onOpenAddModal={openAddContentModal}
                    onEditContent={(content) => {
                      // Nội dung bài viết sửa trên trang bài học (có trình soạn thảo); modal chỉ đổi tiêu đề.
                      if (content.type === "article") {
                        router.push(`/teacher/courses/${courseId}/lessons/${content.lesson_id}`);
                        return;
                      }
                      setEditingContent(content);
                      setCurrentLessonId(content.lesson_id);
                      setEditContentModal(true);
                    }}
                    onViewVideo={(content) => {
                      setPreviewingVideo(content);
                      setVideoPreviewModal(true);
                    }}
                    readOnly={isLocked}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {/* Add section — big button at bottom. Khoá chưa có chương đã có nút "Thêm chương đầu tiên" ở thẻ trống: không lặp CTA. */}
        {!isLocked && sections.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => setSectionDialog(true)}
            className="h-auto w-full gap-2 rounded-xl border-2 border-dashed py-4 text-sm font-medium text-muted-foreground hover:border-primary-300 hover:bg-primary-50/30 hover:text-primary-600 dark:hover:text-primary-400 dark:hover:border-primary-500/30"
          >
            <Plus className="w-5 h-5" /> Thêm chương mới
          </Button>
        )}
        </TabsContent>

        <TabsContent value="reviews">
          <CourseReviewsTab courseId={courseId} />
        </TabsContent>
      </Tabs>

      {/* ═══ Create Section Dialog ═══ */}
      <Dialog open={sectionDialog} onOpenChange={(open) => (open || !sectionBusy) && setSectionDialog(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Thêm chương mới</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Tên chương *</Label>
              <Input value={sectionTitle} onChange={(e) => setSectionTitle(e.target.value)} placeholder="VD: Giới thiệu & Cài đặt" />
            </div>
            <div className="space-y-1.5">
              <Label>Mô tả</Label>
              <Textarea rows={2} value={sectionDesc} onChange={(e) => setSectionDesc(e.target.value)} placeholder="Mô tả ngắn về nội dung chương..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSectionDialog(false)} disabled={sectionBusy}>Huỷ</Button>
            <Button onClick={handleCreateSection} disabled={!sectionTitle.trim() || sectionBusy}>
              {sectionBusy && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
              Tạo chương
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ Create Lesson Dialog ═══ */}
      <Dialog open={!!lessonDialog} onOpenChange={(open) => !open && !lessonBusy && setLessonDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Thêm bài học mới</DialogTitle>
            <DialogDescription>
              Tạo bài học trước, sau đó thêm nội dung (video, livestream, bài tập) trong trang chi tiết.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Tên bài học *</Label>
              <Input value={lessonTitle} onChange={(e) => setLessonTitle(e.target.value)} placeholder="VD: Cú pháp cơ bản" />
            </div>
            <div className="space-y-1.5">
              <Label>Mô tả</Label>
              <Textarea rows={2} value={lessonDesc} onChange={(e) => setLessonDesc(e.target.value)} placeholder="Nội dung bài học..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-lesson-duration">Thời lượng (phút)</Label>
                {/* B-18: placeholder "15" trông như giá trị mặc định nhưng để trống thì không gửi gì (lưu 0 phút).
                    type="text": ô number đọc "1e", "-", "2." thành "" nên bị coi là để trống và lưu im lặng. */}
                <Input
                  id="new-lesson-duration"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={lessonDuration}
                  onChange={(e) => setLessonDuration(e.target.value)}
                  placeholder="Tuỳ chọn"
                  aria-invalid={lessonMinutes.kind === "invalid"}
                  aria-describedby="new-lesson-duration-hint"
                />
                {lessonMinutes.kind === "invalid" ? (
                  <p id="new-lesson-duration-hint" role="alert" className="text-xs text-red-600">
                    {lessonMinutes.message}
                  </p>
                ) : (
                  <p id="new-lesson-duration-hint" className="text-xs text-muted-foreground">Để trống nếu chưa rõ.</p>
                )}
              </div>
              <div className="space-y-3 pt-6">
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Cho xem trước</Label>
                  <Switch checked={lessonPreview} onCheckedChange={setLessonPreview} />
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-sm">Bắt buộc</Label>
                  <Switch checked={lessonMandatory} onCheckedChange={setLessonMandatory} />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLessonDialog(null)} disabled={lessonBusy}>Huỷ</Button>
            <Button onClick={handleCreateLesson} disabled={!lessonTitle.trim() || lessonBusy || lessonMinutes.kind === "invalid"}>
              {lessonBusy && <Loader2 className="w-4 h-4 animate-spin mr-1" />}
              Tạo bài học
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ Class Management Dialog ═══ */}
      <ClassManagementDialog
        courseId={courseId}
        deliveryMode={course.delivery_mode}
        open={classDialog}
        onOpenChange={(next) => {
          setClassDialog(next);
          // Hộp thoại tạo/xoá lớp qua service trực tiếp: làm mới danh sách lớp để callout phản ánh đúng.
          if (!next) void queryClient.invalidateQueries({ queryKey: classKeys.list(courseId) });
        }}
      />

      {/* ═══ Add Content Modal ═══ */}
      <AddContentModal
        open={addContentModal}
        onOpenChange={setAddContentModal}
        onSubmit={handleAddContent}
        lessonId={currentLessonId || ""}
        courseClasses={courseClasses}
        classesLoading={classesLoading}
        classesError={classesError}
        onRetryClasses={() => {
          void refetchClasses();
        }}
        isLoading={isUploading}
        uploadProgress={uploadProgress}
        uploadStatus={uploadStatus}
        onVideoFileSelect={handleVideoFileSelect}
        onCancelUpload={handleCancelUpload}
        uploadedVideoUrl={uploadedVideoUrl}
      />

      {/* ═══ Edit Content Modal ═══ */}
      <EditContentModal
        open={editContentModal}
        onOpenChange={setEditContentModal}
        content={editingContent}
        lessonId={currentLessonId || ""}
        onSuccess={() => {
          setEditContentModal(false);
          setEditingContent(null);
        }}
      />

      {/* ═══ Video Preview Modal ═══ */}
      <VideoPreviewModal
        open={videoPreviewModal}
        onOpenChange={setVideoPreviewModal}
        content={previewingVideo}
      />
    </div>
  );
}

// ─── Class Management Dialog ────────────────────────────────────────────────

function ClassManagementDialog({
  courseId,
  deliveryMode,
  open,
  onOpenChange,
}: {
  courseId: string;
  deliveryMode?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [classes, setClasses] = useState<Array<{
    id: string;
    name: string;
    description?: string;
    max_students?: number;
    student_count?: number;
    status?: string;
  }>>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Fetch classes when dialog opens
  useEffect(() => {
    if (open) {
      setLoading(true);
      import("@/services/class.service").then(({ classService }) => {
        classService.list(courseId)
          .then((data) => {
            setClasses(data || []);
            setShowCreateForm(data?.length === 0);
          })
          .catch(() => setClasses([]))
          .finally(() => setLoading(false));
      });
    }
  }, [open, courseId]);

  const handleDelete = async (classId: string) => {
    if (!confirm("Bạn có chắc muốn xoá lớp này?")) return;
    setDeleting(classId);
    try {
      const { classService } = await import("@/services/class.service");
      await classService.delete(courseId, classId);
      toast.success("Đã xoá lớp học");
      setClasses((prev) => prev.filter((c) => c.id !== classId));
    } catch (err) {
      toast.error(getErrorMessage(err, "Không thể xoá lớp học"));
    } finally {
      setDeleting(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Form tạo lớp có thêm lịch học + bảng đề xuất: rộng hơn và cuộn được trong khung nhìn. */}
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Quản lý lớp học</DialogTitle>
          <DialogDescription>
            {classes.length > 0
              ? `Có ${classes.length} lớp trong khoá học này`
              : "Chưa có lớp nào. Tạo lớp để quản lý học viên."}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : showCreateForm ? (
          /* ── Create Form ── */
          <ClassCreateForm
            courseId={courseId}
            deliveryMode={deliveryMode}
            onCreated={(created) => {
              setClasses((prev) => [...prev, created]);
              setShowCreateForm(false);
            }}
            onCancel={classes.length > 0 ? () => setShowCreateForm(false) : undefined}
          />
        ) : (
          /* ── Class List ── */
          <div className="space-y-3">
            {classes.map((cls) => (
              <div key={cls.id} className="flex items-center gap-3 p-3 border rounded-xl hover:bg-muted/50 transition-colors">
                <div className="w-10 h-10 rounded-lg bg-primary-100 flex items-center justify-center text-primary-600 font-semibold dark:bg-primary-500/15 dark:text-primary-400">
                  {cls.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{cls.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {cls.student_count ?? 0} học viên
                    {cls.max_students && ` / ${cls.max_students}`}
                    {` · ${getClassStatusLabel(cls.status)}`}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="h-auto rounded-md px-2.5 py-1.5 text-xs shadow-none">
                  <Link href={`/teacher/classes/${cls.id}`}>Quản lý</Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="h-auto rounded-md px-2.5 py-1.5 text-xs shadow-none">
                  <Link href={`/teacher/classes/${cls.id}/attendance`}>Điểm danh</Link>
                </Button>
                {/* Chốt 05/12/2026: lớp còn học viên không xoá được (backend 409 CLASS_HAS_STUDENTS) nên không hiện nút xoá. */}
                {(cls.student_count ?? 0) === 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Xoá lớp ${cls.name}`}
                  onClick={() => handleDelete(cls.id)}
                  disabled={deleting === cls.id}
                >
                  {deleting === cls.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </Button>
                )}
              </div>
            ))}

            <Button
              variant="ghost"
              onClick={() => setShowCreateForm(true)}
              className="h-auto w-full gap-2 rounded-xl border-2 border-dashed py-3 text-sm font-normal text-muted-foreground hover:border-primary-300 hover:bg-transparent hover:text-primary-600 dark:hover:text-primary-400 dark:hover:border-primary-500/30"
            >
              <Plus className="w-4 h-4" /> Thêm lớp mới
            </Button>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Đóng</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Video Preview Modal ────────────────────────────────────────────────────

function VideoPreviewModal({
  open,
  onOpenChange,
  content,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: LessonContent | null;
}) {
  if (!content) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{content.title}</DialogTitle>
          <DialogDescription>Xem trước video bài giảng</DialogDescription>
        </DialogHeader>

        {/* Radix chỉ mount phần thân khi hộp thoại mở: các hook tải video (query /info, hls.js) không
            chạy khi modal đóng. */}
        <VideoPreviewBody content={content} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function VideoPreviewBody({ content, onClose }: { content: LessonContent; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const queryClient = useQueryClient();

  // S1: /api/hls/* chỉ phục vụ URL KÝ do API cấp. Giảng viên sở hữu khoá còn có `video_url` (file
  // gốc ký) để xem tạm khi HLS chưa xử lý xong — API chỉ cấp field này cho chủ khoá/admin.
  const { source, src, isChecking } = useLessonVideoSource(content, true);

  // URL ký hết hạn giữa chừng (403): lấy lại nội dung bài học để có URL mới, không tự dựng URL.
  const refreshSource = useCallback(async () => {
    const contents = await queryClient.fetchQuery({
      queryKey: lessonContentKeys.contents(content.lesson_id),
      queryFn: () => lessonContentService.getContents(content.lesson_id),
      staleTime: 0,
    });
    const next = pickVideoSource(contents.find((c) => c.id === content.id), true);
    return next.state === "ready" ? next.src : null;
  }, [content.id, content.lesson_id, queryClient]);

  const { error: playbackError } = useHlsSource(videoRef, src, {
    autoPlay: true,
    refreshSource,
    hlsConfig: {
      maxBufferLength: 30, // Max 30 giây buffer
      maxMaxBufferLength: 60, // Max 60 giây total
      maxBufferSize: 10 * 1000 * 1000, // 10MB max buffer (giảm bandwidth)
      startLevel: 0, // Bắt đầu với quality thấp nhất
      abrMaxWithRealBitrate: true, // Sử dụng bitrate thực
      abrBandWidthFactor: 0.7, // Conservative bandwidth estimate
    },
  });

  const emptyMessage =
    source.state === "processing" ? VIDEO_PROCESSING_MESSAGE : "Video chưa được upload hoặc đang xử lý";

  return (
    <>
      <div className="aspect-video bg-black rounded-lg overflow-hidden relative">
        {isChecking ? (
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <Loader2 className="w-8 h-8 animate-spin" />
          </div>
        ) : src ? (
          <>
            <video
              ref={videoRef}
              controls
              className="w-full h-full"
            >
              Trình duyệt không hỗ trợ video.
            </video>
            {playbackError && (
              <div
                role="alert"
                className="absolute inset-0 flex items-center justify-center bg-black text-white text-center p-4"
              >
                <p className="text-red-400 mb-2">{playbackError}</p>
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-4 text-center text-white">
            <p>{emptyMessage}</p>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        {/* Chỉ file gốc (mp4) mới mở được ở tab mới; playlist .m3u8 không xem được trực tiếp. */}
        {src && !src.includes(".m3u8") && (
          <Button onClick={() => window.open(src, "_blank")}>
            <Eye className="w-4 h-4 mr-2" />
            Mở trong tab mới
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

// ─── Edit Content Modal ─────────────────────────────────────────────────────

function EditContentModal({
  open,
  onOpenChange,
  content,
  lessonId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: LessonContent | null;
  lessonId: string;
  onSuccess: () => void;
}) {
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  /** Ô thời lượng ở dạng chuỗi `phút:giây`; rỗng = không đổi (xem `handleSave`). */
  const [durationText, setDurationText] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  /** Q2-04: phần điểm đạt / số lần làm tối đa của quiz đã đổi (do QuizSettingsEditor báo lên). */
  const [quizSettings, setQuizSettings] = useState<QuizSettingsEditState>({ payload: null, blocked: false });
  /** Bộ test + giới hạn chấm của bài code đã đổi (do ExerciseSettingsEditor báo lên). */
  const [exerciseSettings, setExerciseSettings] = useState<ExerciseSettingsEditState>({ plan: null, blocked: false });
  /** Tăng sau một lần lưu bộ test lỗi giữa chừng: dựng lại editor từ dữ liệu ĐÃ LƯU vừa nạp lại. */
  const [exerciseEditorKey, setExerciseEditorKey] = useState(0);
  /** Chặn bấm lưu lần hai trong lúc đang lưu (state `isSaving` chỉ có hiệu lực sau lần render kế tiếp). */
  const savingRef = useRef(false);
  const queryClient = useQueryClient();

  // Sync state when content changes
  useEffect(() => {
    if (content) {
      setTitle(content.title);
      setVideoUrl(content.video_url || "");
      // Nạp thời lượng đang lưu (giây, backend) về dạng `phút:giây` cho dễ đọc/sửa.
      setDurationText(formatLessonDuration(content.duration));
    }
  }, [content]);

  // Ô thời lượng gõ sai thì chặn lưu (xem ghi chú ở form tạo nội dung).
  const durationInvalid =
    content?.type === "video" && parseLessonDuration(durationText).kind === "invalid";
  const quizSettingsId = content?.type === "quiz" ? content.quiz_id : undefined;
  const exerciseId = content?.type === "exercise" ? content.exercise_id : undefined;
  const saveBlocked = durationInvalid || quizSettings.blocked || exerciseSettings.blocked;
  // Q5-T03: nút lưu đã bị khoá khi còn câu hỏi chưa lưu (Q4-T03) nhưng "Huỷ"/Esc/bấm nền vẫn đóng thẳng và mất
  // chỉnh sửa không báo. Có câu chưa lưu thì hỏi trước khi đóng.
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const hasUnsavedQuestions = (quizSettings.unsavedQuestions ?? 0) > 0;
  const requestOpenChange = (next: boolean) => {
    if (!next && hasUnsavedQuestions && !isSaving) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(next);
  };

  const handleSave = async () => {
    if (!content || !title.trim() || saveBlocked || savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const { lessonContentService } = await import("@/services/lesson-content.service");

      // Q2-04: lưu cài đặt quiz TRƯỚC tiêu đề — lỗi (vd. 400 ngoài khoảng) thì dừng, không để lưu nửa chừng.
      if (quizSettingsId && quizSettings.payload) {
        try {
          const { quizService } = await import("@/services/quiz.service");
          await quizService.update(quizSettingsId, quizSettings.payload);
          queryClient.invalidateQueries({ queryKey: quizKeys.byId(quizSettingsId) });
        } catch (err) {
          toast.error(getErrorMessage(err, "Không thể lưu cài đặt bài trắc nghiệm"));
          return;
        }
      }

      // Bộ test / giới hạn chấm của bài code: lưu TRƯỚC tiêu đề, lỗi thì dừng và báo đúng lý do backend.
      if (exerciseId && exerciseSettings.plan) {
        try {
          await applyExerciseEditPlan(exerciseId, exerciseSettings.plan);
        } catch (err) {
          /*
            Kế hoạch gồm nhiều request tuần tự: lỗi ở request thứ N thì N-1 request trước ĐÃ lưu. Chờ nạp lại
            xong (nút lưu vẫn khoá, không gửi trùng) rồi dựng lại editor từ dữ liệu đã lưu, và nói rõ cho giảng
            viên — không để form giữ bản nháp lệch backend rồi lần lưu sau báo thành công giả.
          */
          await queryClient.invalidateQueries({ queryKey: exerciseEditKeys.detail(exerciseId) });
          setExerciseEditorKey((k) => k + 1);
          toast.error(
            `Lưu bộ test chưa xong: ${getErrorMessage(err, "lỗi không xác định")}. Phần đã lưu được giữ lại; bộ test đã được nạp lại theo dữ liệu đã lưu, kiểm tra và nhập lại phần còn thiếu.`,
          );
          return;
        }
        await queryClient.invalidateQueries({ queryKey: exerciseEditKeys.detail(exerciseId) });
      }

      /*
        C-6: chỉ video mới có thời lượng, và chỉ gửi khi giáo viên thực sự nhập.
        Ô trống → KHÔNG gửi khoá `duration`; gửi `duration: 0` sẽ bị backend đọc là
        "chưa biết" và vô hiệu hoá luôn thời lượng đang lưu. Hệ quả: xoá trắng ô
        không xoá được thời lượng cũ — đã nói rõ trong gợi ý của ô nhập.
      */
      const parsedDuration = parseLessonDuration(durationText);

      await lessonContentService.updateContent(lessonId, content.id, {
        title: title.trim(),
        ...(content.type === "video" && parsedDuration.kind === "valid"
          ? { duration: parsedDuration.seconds }
          : {}),
      });
      // Invalidate lesson contents query
      // B-04: key cũ ["lesson-contents", id] không khớp lessonContentKeys ("lesson-content") nên sửa xong danh sách không đổi.
      queryClient.invalidateQueries({ queryKey: lessonContentKeys.contents(lessonId) });
      toast.success("Đã cập nhật nội dung");
      onSuccess();
    } catch {
      toast.error("Không thể cập nhật nội dung");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  if (!content) return null;

  return (
    <>
    <Dialog open={open} onOpenChange={requestOpenChange}>
      <DialogContent className={cn(exerciseId || quizSettingsId ? "max-w-2xl max-h-[90vh] overflow-y-auto" : "max-w-md")}>
        <DialogHeader>
          <DialogTitle>Chỉnh sửa nội dung</DialogTitle>
          <DialogDescription>
            Cập nhật thông tin {content.type === "video" ? "video" : content.type === "livestream" ? "buổi học trực tiếp" : "bài tập"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">Tiêu đề</Label>
            <Input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nhập tiêu đề..."
            />
          </div>

          {content.type === "video" && (
            <div className="space-y-2">
              <Label htmlFor="edit-video-url">Đường dẫn video</Label>
              <Input
                id="edit-video-url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://..."
                disabled
              />
              <p className="text-xs text-muted-foreground">
                URL video không thể thay đổi. Để đổi video, vui lòng xoá và tạo mới.
              </p>
            </div>
          )}

          {/*
            C-6: video ngoài hệ thống upload không có thời lượng nào server tự đọc
            được → bài học không bao giờ hoàn thành được. Đây là chỗ duy nhất sửa được
            thời lượng của nội dung đã tạo.
          */}
          {content.type === "video" && (
            <VideoDurationField
              value={durationText}
              onChange={setDurationText}
              videoUrl={content.video_url}
              isEditing
            />
          )}

          {/* Q2-04: điểm đạt (%) và số lần làm tối đa của bài trắc nghiệm đã tạo. */}
          {quizSettingsId && <QuizSettingsEditor quizId={quizSettingsId} onChange={setQuizSettings} />}

          {/* Bộ test (kể cả test ẩn) và giới hạn thời gian / bộ nhớ / điểm đạt của bài code đã tạo. */}
          {exerciseId && (
            <ExerciseSettingsEditor
              key={`${exerciseId}:${exerciseEditorKey}`}
              exerciseId={exerciseId}
              onChange={setExerciseSettings}
            />
          )}
        </div>

        {(quizSettings.unsavedQuestions ?? 0) > 0 && (
          <p role="alert" className="text-sm text-amber-700">
            Còn {quizSettings.unsavedQuestions} câu hỏi chưa lưu. Hãy bấm &ldquo;Lưu câu&rdquo; ở từng câu (hoặc hoàn tác
            chỉnh sửa) trước khi lưu thay đổi.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => requestOpenChange(false)}>Huỷ</Button>
          <Button onClick={handleSave} disabled={!title.trim() || isSaving || saveBlocked}>
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Lưu thay đổi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <ConfirmDialog
      open={confirmDiscard}
      onOpenChange={setConfirmDiscard}
      title="Bỏ chỉnh sửa chưa lưu?"
      description={`Còn ${quizSettings.unsavedQuestions ?? 0} câu hỏi chưa lưu. Đóng bây giờ sẽ mất các chỉnh sửa đó.`}
      confirmLabel="Bỏ chỉnh sửa"
      cancelLabel="Tiếp tục chỉnh sửa"
      destructive
      onConfirm={() => {
        setConfirmDiscard(false);
        onOpenChange(false);
      }}
    />
    </>
  );
}
