"use client";
import { BookmarkPlus, Download, Eye, FilePenLine, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DesignProject, SlideTheme, TeachingArtifact } from "@/lib/open-design/project";
import { cn } from "@/lib/utils";
import { ArtifactEditor } from "./artifact-editor";
import { QuizPreview } from "./quiz-preview";
import { LessonPartPreview } from "./lesson-part-preview";
import { LessonPartEditor } from "./lesson-part-editor";
import { SlideDeckView } from "./slide-deck-view";
import { KindIcon } from "./kind-icon";
import { KIND_META } from "@/lib/open-design/project";

const THEMES: { value: SlideTheme; label: string }[] = [
  { value: "blue", label: "ForteX" },
  { value: "ink", label: "Tối giản" },
  { value: "forest", label: "Học thuật" },
  { value: "ocean", label: "Đại dương" },
  { value: "sunset", label: "Ấm áp" },
];

export function ArtifactPane({
  project,
  draft,
  dirty,
  busy,
  exporting,
  valid,
  slideIndex,
  onSlideIndex,
  tab,
  onTab,
  onChange,
  onSave,
  onRestore,
  onTheme,
  onPowerPoint,
  onHTML,
  onJSON,
  quizKey,
  onSaveToLesson,
  saving = false,
}: {
  project: DesignProject;
  draft: TeachingArtifact;
  dirty: boolean;
  busy: boolean;
  exporting: boolean;
  valid: boolean;
  slideIndex: number;
  onSlideIndex: (n: number) => void;
  tab: "preview" | "edit";
  onTab: (tab: "preview" | "edit") => void;
  onChange: (a: TeachingArtifact) => void;
  onSave: () => void;
  onRestore: (id: string) => void;
  onTheme: (t: SlideTheme) => void;
  onPowerPoint: () => void;
  onHTML: () => void;
  onJSON: () => void;
  quizKey: number;
  onSaveToLesson?: () => void;
  saving?: boolean;
}) {
  // Dàn ý, bài đọc và bài tập lập trình: xem trước / sửa bằng form riêng, tải về dạng JSON.
  const lessonPart =
    draft.kind === "outline" || draft.kind === "reading" || draft.kind === "exercise"
      ? draft
      : null;
  const selectTrigger = "h-9 w-auto gap-2 px-3 py-1 text-sm sm:min-w-[7rem]";
  return (
    <section
      className="teaching-tools flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-card border bg-card shadow-card"
      data-slide-theme={project.theme}
      aria-label="Preview và chỉnh sửa kết quả"
    >
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <KindIcon kind={draft.kind} className="h-3.5 w-3.5" />
            {KIND_META[draft.kind].label}
          </p>
          <h2 className="truncate text-base font-semibold leading-snug" title={draft.title}>
            {draft.title}
          </h2>
        </div>
        <Button
          size="sm"
          variant="ghost"
          disabled={!dirty || busy}
          onClick={onSave}
          title="Lưu phiên bản"
          aria-label="Lưu"
          className="max-sm:w-9 max-sm:px-0"
        >
          <Save className="h-4 w-4 sm:mr-1.5" />
          <span className="max-sm:sr-only">Lưu</span>
        </Button>
        {onSaveToLesson && (
          <Button
            size="sm"
            variant="outline"
            className="max-sm:px-3"
            disabled={!valid || busy || saving}
            onClick={onSaveToLesson}
            title="Lưu bản nháp vào một bài giảng của bạn"
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <BookmarkPlus className="mr-1.5 hidden h-4 w-4 sm:block" />
            )}
            Lưu vào bài giảng
          </Button>
        )}
        <Button
          size="sm"
          className="max-sm:px-3"
          disabled={!valid || exporting}
          onClick={draft.kind === "slides" ? onPowerPoint : lessonPart ? onJSON : onHTML}
        >
          <Download className="mr-1.5 hidden h-4 w-4 sm:block" />
          {exporting
            ? "Đang xuất…"
            : draft.kind === "slides"
              ? "PowerPoint"
              : lessonPart
                ? "Tải JSON"
                : "Tải form"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2 sm:px-4">
        <ToggleGroup
          type="single"
          value={tab}
          onValueChange={(value) => value && onTab(value as typeof tab)}
          className="inline-flex gap-0 rounded-full bg-muted p-1"
          aria-label="Chế độ xem"
        >
          {(
            [
              ["preview", "Xem trước", Eye],
              ["edit", "Chỉnh sửa", FilePenLine],
            ] as const
          ).map(([value, label, Icon]) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="h-auto gap-1.5 rounded-full px-2.5 py-1.5 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs sm:px-3"
            >
              <Icon className="h-4 w-4" />
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {project.versions.length > 1 && (
          <Select value={project.activeVersion ?? ""} onValueChange={(value) => onRestore(value)}>
            <SelectTrigger aria-label="Phiên bản" disabled={busy} className={selectTrigger}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {project.versions.map((v, i) => (
                <SelectItem value={v.id} key={v.id}>
                  {`v${i + 1} · ${v.artifact.kind === "slides" ? "Slide" : KIND_META[v.artifact.kind].label}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {(draft.kind === "slides" || draft.kind === "quiz") && (
          <Select value={project.theme} onValueChange={(value) => onTheme(value as SlideTheme)}>
            <SelectTrigger aria-label="Phong cách" disabled={busy} className={selectTrigger}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEMES.map((theme) => (
                <SelectItem key={theme.value} value={theme.value}>
                  {theme.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {dirty && (
        <p
          role="status"
          className="border-b bg-amber-50 px-4 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
        >
          Có chỉnh sửa chưa lưu.
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-muted/30">
        {lessonPart && tab === "edit" ? (
          <LessonPartEditor artifact={lessonPart} onChange={onChange} disabled={busy} />
        ) : lessonPart ? (
          <LessonPartPreview artifact={lessonPart} />
        ) : draft.kind === "quiz" && tab === "edit" ? (
          <ArtifactEditor
            artifact={draft}
            onChange={onChange}
            slideIndex={slideIndex}
            onSlideIndexChange={onSlideIndex}
            disabled={busy}
          />
        ) : draft.kind === "quiz" ? (
          <QuizPreview key={quizKey} title={draft.title} questions={draft.questions} />
        ) : draft.kind === "slides" && draft.slides.length ? (
          <SlideDeckView
            deck={draft}
            theme={project.theme}
            slideIndex={slideIndex}
            onSlideIndex={onSlideIndex}
            editable={tab === "edit" && !busy}
            onPatch={(patch) =>
              onChange({
                ...draft,
                slides: draft.slides.map((slide, i) =>
                  i === Math.min(slideIndex, draft.slides.length - 1) ? { ...slide, ...patch } : slide
                ),
              })
            }
          />
        ) : null}
        {draft.kind === "slides" && tab === "edit" && (
          <div className="border-t">
            <p className="px-4 pt-4 text-sm text-muted-foreground sm:px-6">
              Bấm vào chữ trên slide để sửa. Enter để xác nhận, Escape để huỷ.
            </p>
            <ArtifactEditor
              artifact={draft}
              onChange={onChange}
              slideIndex={slideIndex}
              onSlideIndexChange={onSlideIndex}
              disabled={busy}
            />
          </div>
        )}
      </div>
      <footer className="flex items-center gap-4 border-t px-4 py-2.5 text-xs text-muted-foreground">
        <span>Bản nháp · chưa xuất bản</span>
        {!lessonPart && (
          <Button
            type="button"
            variant="ghost"
            className="h-auto px-1 py-0.5 text-xs font-medium text-muted-foreground hover:bg-transparent hover:text-primary"
            disabled={!valid}
            onClick={draft.kind === "slides" ? onHTML : onJSON}
          >
            {draft.kind === "slides" ? "Xuất HTML" : "Câu hỏi & đáp án JSON"}
          </Button>
        )}
      </footer>
    </section>
  );
}
