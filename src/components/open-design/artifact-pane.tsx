"use client";
import type { DesignProject, SlideTheme, TeachingArtifact } from "@/lib/open-design/project";
import { ArtifactEditor } from "./artifact-editor";
import { QuizPreview } from "./quiz-preview";
import { LessonPartPreview } from "./lesson-part-preview";
import { LessonPartEditor } from "./lesson-part-editor";
import { SlideDeckView } from "./slide-deck-view";
import { ArtifactPaneHeader } from "./artifact-pane-header";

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
  onClose,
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
  /** Có thì header có nút X đóng panel. */
  onClose?: () => void;
}) {
  // Dàn ý, bài đọc và bài tập lập trình: xem trước / sửa bằng form riêng, tải về dạng JSON.
  const lessonPart =
    draft.kind === "outline" || draft.kind === "reading" || draft.kind === "exercise"
      ? draft
      : null;
  return (
    <section
      className="teaching-tools flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-card"
      data-slide-theme={project.theme}
      aria-label="Preview và chỉnh sửa kết quả"
    >
      <ArtifactPaneHeader
        project={project}
        draft={draft}
        tab={tab}
        onTab={onTab}
        onRestore={onRestore}
        onSaveToLesson={onSaveToLesson}
        saving={saving}
        onClose={onClose}
        lessonPart={!!lessonPart}
        dirty={dirty}
        busy={busy}
        valid={valid}
        exporting={exporting}
        onSave={onSave}
        onTheme={onTheme}
        onPowerPoint={onPowerPoint}
        onHTML={onHTML}
        onJSON={onJSON}
      />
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
    </section>
  );
}
