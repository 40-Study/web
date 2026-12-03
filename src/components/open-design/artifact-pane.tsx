"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Download,
  Eye,
  FilePenLine,
  Loader2,
  Maximize2,
  Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { DesignProject, SlideTheme, TeachingArtifact } from "@/lib/open-design/project";
import { cn } from "@/lib/utils";
import { SlideSheet } from "./slide-sheet";
import { ArtifactEditor } from "./artifact-editor";
import { QuizPreview } from "./quiz-preview";
import { LessonPartPreview } from "./lesson-part-preview";
import { LessonPartEditor } from "./lesson-part-editor";
import { KIND_META } from "@/lib/open-design/project";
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
  const [presenting, setPresenting] = useState(false);
  const selected =
    draft.kind === "slides" ? draft.slides[Math.min(slideIndex, draft.slides.length - 1)] : null;
  // Dàn ý, bài đọc và bài tập lập trình: xem trước / sửa bằng form riêng, tải về dạng JSON.
  const lessonPart =
    draft.kind === "outline" || draft.kind === "reading" || draft.kind === "exercise"
      ? draft
      : null;
  return (
    <section
      className="od-artifact-pane"
      data-slide-theme={project.theme}
      aria-label="Preview và chỉnh sửa kết quả"
    >
      <div className="od-artifact-top">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{draft.title}</span>
        <Button
          size="sm"
          variant="ghost"
          disabled={!dirty || busy}
          onClick={onSave}
          title="Lưu phiên bản"
        >
          <Save className="mr-1.5 h-3.5 w-3.5" />
          Lưu
        </Button>
        {onSaveToLesson && (
          <Button
            size="sm"
            variant="outline"
            disabled={!valid || busy || saving}
            onClick={onSaveToLesson}
            title="Lưu bản nháp vào một bài giảng của bạn"
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <BookmarkPlus className="mr-1.5 h-3.5 w-3.5" />
            )}
            Lưu vào bài giảng
          </Button>
        )}
        <Button
          size="sm"
          disabled={!valid || exporting}
          onClick={draft.kind === "slides" ? onPowerPoint : lessonPart ? onJSON : onHTML}
        >
          <Download className="mr-1.5 h-3.5 w-3.5" />
          {exporting
            ? "Đang xuất…"
            : draft.kind === "slides"
              ? "PowerPoint"
              : lessonPart
                ? "Tải JSON"
                : "Tải form"}
        </Button>
      </div>
      <div className="od-artifact-toolbar">
        <div className="od-view-tabs">
          <button aria-pressed={tab === "preview"} onClick={() => onTab("preview")}>
            <Eye className="h-3.5 w-3.5" />
            Xem trước
          </button>
          <button aria-pressed={tab === "edit"} onClick={() => onTab("edit")}>
            <FilePenLine className="h-3.5 w-3.5" />
            Chỉnh sửa
          </button>
        </div>
        <Select value={project.activeVersion ?? ""} onValueChange={(value) => onRestore(value)}>
          <SelectTrigger
            aria-label="Phiên bản"
            disabled={busy}
            className="h-8 w-auto min-w-[7.5rem] gap-2 px-2.5 py-1 text-xs"
          >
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
        <Select value={project.theme} onValueChange={(value) => onTheme(value as SlideTheme)}>
          <SelectTrigger
            aria-label="Phong cách"
            disabled={busy}
            className="h-8 w-auto min-w-[7rem] gap-2 px-2.5 py-1 text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="blue">ForteX</SelectItem>
            <SelectItem value="ink">Tối giản</SelectItem>
            <SelectItem value="forest">Học thuật</SelectItem>
            <SelectItem value="ocean">Đại dương</SelectItem>
            <SelectItem value="sunset">Ấm áp</SelectItem>
          </SelectContent>
        </Select>
        {draft.kind === "slides" && (
          <button
            type="button"
            className="od-icon-button ml-auto"
            aria-label="Trình chiếu"
            onClick={() => setPresenting(true)}
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        )}
      </div>
      {dirty && (
        <p className="border-b px-4 py-2 text-[11px] text-amber-700 dark:text-amber-400">
          Có chỉnh sửa chưa lưu.
        </p>
      )}
      <div className="od-artifact-body">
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
        ) : draft.kind === "slides" && selected ? (
          <div className="od-deck-layout">
            <nav className="od-slide-rail" aria-label="Danh sách slide">
              {draft.slides.map((slide, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Chọn slide ${i + 1}`}
                  aria-current={slideIndex === i ? "true" : undefined}
                  onClick={() => onSlideIndex(i)}
                >
                  <span>{i + 1}</span>
                  <div
                    className={cn("od-slide-mini", slideIndex === i && "od-slide-mini--active")}
                    data-layout={slide.layout}
                  >
                    <span>{slide.title}</span>
                  </div>
                </button>
              ))}
            </nav>
            <div className="od-deck-stage">
              <div className="od-deck-sheet">
                <SlideSheet
                  key={slideIndex}
                  slide={selected}
                  index={slideIndex}
                  total={draft.slides.length}
                  onChange={
                    tab === "edit" && !busy
                      ? (patch) =>
                          onChange({
                            ...draft,
                            slides: draft.slides.map((slide, i) =>
                              i === slideIndex ? { ...slide, ...patch } : slide
                            ),
                          })
                      : undefined
                  }
                />
              </div>
              <div className="od-deck-controls">
                <button
                  aria-label="Slide trước"
                  disabled={slideIndex === 0}
                  onClick={() => onSlideIndex(slideIndex - 1)}
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <span>
                  {slideIndex + 1} / {draft.slides.length}
                </span>
                <button
                  aria-label="Slide tiếp"
                  disabled={slideIndex === draft.slides.length - 1}
                  onClick={() => onSlideIndex(slideIndex + 1)}
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              <details className="od-speaker-notes">
                <summary>Ghi chú giảng viên</summary>
                <p>{selected.notes || "Chưa có ghi chú cho slide này."}</p>
              </details>
            </div>
          </div>
        ) : null}
        {draft.kind === "slides" && tab === "edit" && (
          <>
            <p className="px-4 text-xs text-muted-foreground">
              Bấm vào chữ trên slide để sửa. Enter để xác nhận, Escape để huỷ.
            </p>
            <ArtifactEditor
              artifact={draft}
              onChange={onChange}
              slideIndex={slideIndex}
              onSlideIndexChange={onSlideIndex}
              disabled={busy}
            />
          </>
        )}
      </div>
      <footer className="od-artifact-bottom">
        <span>Bản nháp · chưa xuất bản</span>
        {!lessonPart && (
          <button disabled={!valid} onClick={draft.kind === "slides" ? onHTML : onJSON}>
            {draft.kind === "slides" ? "Xuất HTML" : "Câu hỏi & đáp án JSON"}
          </button>
        )}
      </footer>
      <Dialog open={presenting} onOpenChange={setPresenting}>
        <DialogContent className="teaching-tools w-[95vw] max-w-[1400px] bg-background p-4">
          <DialogTitle>Trình chiếu</DialogTitle>
          {draft.kind === "slides" && selected && (
            <div
              data-slide-theme={project.theme}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  onSlideIndex(Math.min(draft.slides.length - 1, slideIndex + 1));
                }
                if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  onSlideIndex(Math.max(0, slideIndex - 1));
                }
              }}
            >
              <SlideSheet slide={selected} index={slideIndex} total={draft.slides.length} />
              <div className="od-deck-controls">
                <Button
                  variant="outline"
                  disabled={slideIndex === 0}
                  onClick={() => onSlideIndex(slideIndex - 1)}
                >
                  Trước
                </Button>
                <span>
                  {slideIndex + 1}/{draft.slides.length}
                </span>
                <Button
                  disabled={slideIndex === draft.slides.length - 1}
                  onClick={() => onSlideIndex(slideIndex + 1)}
                >
                  Tiếp
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
