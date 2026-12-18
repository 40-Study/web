"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, notFound, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Loader2, Star } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PlayerHeader,
  PlayerLessonSidebar,
  PlayerTabs,
  QuizLessonContent,
  HeartbeatVideo,
  LessonLockedNotice,
  LessonStudyTools,
  KeyboardShortcutsDialog,
  LessonLoadError,
} from "@/components/player";
import type { StudyToolKey } from "@/components/player";
import { LessonCodeWorkspace } from "@/components/player/lesson-code-workspace";
import { isPartnerFeeExpiredError, PartnerFeeLockedNotice } from "@/components/platform-fee/partner-fee-locked-notice";
import { NonVideoLessonContent } from "@/components/player/non-video-lesson-content";
import {
  announceCourseCompleted,
  isCourseCompleted,
} from "@/components/player/lesson-progress-sync";
import { pickCompanionArticle, pickPrimaryContent, quizzesForTab, resolveLessonKind, toPlayerLessonType } from "@/components/player/lesson-kind";
import { ArticleContentView } from "@/components/lesson/article-content-view";
import { LessonSessionFeedback } from "@/components/player/lesson-session-feedback";
import { VodAttentionQuiz } from "@/components/player/vod-attention-quiz";
import { FocusModeExitButton } from "@/components/player/focus-mode-exit-button";
import { FOCUS_MODE_SHORTCUT_ROW, useFocusMode } from "@/components/player/use-focus-mode";
import { useSuppressAiAssistant } from "@/components/ai/global/ai-assistant-suppression";
import { useEngagementTracker } from "@/hooks/use-engagement-tracker";
import { lessonDurationLabel } from "@/components/player/lesson-duration-label";
import { resolveLivestreamRoomHref } from "@/lib/lesson-content-link";
import type { LessonProgressResponse } from "@/services/enrollment.service";
import type { LessonContent } from "@/services/lesson-content.service";
import type { Quiz } from "@/services/quiz.service";
import { QuizAttemptReview } from "@/components/quiz";
import { summarizeAttempt } from "@/lib/quiz-attempt-summary";
import { useCourseBySlug } from "@/hooks/queries/use-courses";
import { useMyEnrollments } from "@/hooks/queries/use-enrollments";
import { useSections } from "@/hooks/queries/use-sections";
import { useLessonContents } from "@/hooks/queries/use-lesson-content";
import { useHlsInfo } from "@/hooks/use-hls";
import { HlsAuthError } from "@/services/hls.service";
import {
  extractUploadId,
  pickVideoSource,
  signedQueryOf,
  VIDEO_PROCESSING_MESSAGE,
} from "@/lib/hls-playback";
import {
  useQuiz,
  useStartQuiz,
  useSubmitQuiz,
  useQuizzesByLesson,
  useSaveQuizAnswer,
  useQuizAttemptDetail,
} from "@/hooks/queries/use-quiz";
import { resolveResumeSeconds, findPreviousLesson } from "@/lib/lesson-lock";
import { NotFoundError } from "@/lib/errors";
import { detectPlatform } from "@/lib/keyboard-shortcut-label";
import type { VideoPlayerHandle } from "@/components/lesson/video-player";
import type { StartQuizResponse } from "@/services/quiz.service";
import type { PlayerCourse, PlayerChapter, PlayerLesson } from "@/types/course-player";
import type { Section } from "@/types/section";
import type { Lesson } from "@/types/lesson";
import type { ApiCourse } from "@/services/course.service";
import { Skeleton } from "@/components/ui/skeleton";

// ─── Backend → PlayerCourse mapping ────────────────────────────────────────

/**
 * Backend → PlayerCourse mapping.
 *
 * `locked` / `lock_reason` / `progress` đến TỪ SERVER (contract §2) — KHÔNG suy ra
 * ở client. Trước đây chỗ này gán `locked: !lesson.is_preview`, tức mọi bài không
 * phải preview đều bị khoá, kể cả bài đã học xong. Server là nguồn duy nhất.
 *
 * `currentLessonType`: curriculum KHÔNG trả loại bài học (`lesson.type` deprecated, luôn rỗng) nên
 * loại chỉ biết được cho bài ĐANG XEM, từ lesson content (`resolveLessonKind`). Bài khác mặc định "video".
 */
function mapSectionsToChapters(
  sections: Section[],
  currentLessonType?: { lessonId: string; type: PlayerLesson["type"]; actualSeconds?: number | null }
): PlayerChapter[] {
  return sections.map((section) => ({
    id: section.id,
    title: section.title,
    lessons: (section.lessons ?? []).map((lesson: Lesson) => ({
      id: lesson.id,
      title: lesson.title,
      // Review vòng 1 (#12, quyết định Q3): `lesson.duration` (@deprecated) là
      // ĐƠN VỊ PHÚT (alias của `duration_minutes`), KHÔNG phải giây — dòng cũ
      // chia nó cho 60 để lấy phút, tức coi nhầm phút thành giây. Nguồn đúng
      // là `duration_minutes` (phút, chỉ dùng hiển thị); giây thật lấy từ
      // lesson content (`lessonVideo.duration`, xem `durationSeconds` dưới).
      // QA-A-17: bài đang xem dùng số giây THẬT (xem lesson-duration-label.ts), bài khác giữ ước lượng theo phút.
      duration: lessonDurationLabel(
        lesson.duration_minutes,
        currentLessonType?.lessonId === lesson.id ? currentLessonType.actualSeconds : undefined
      ),
      type: currentLessonType?.lessonId === lesson.id ? currentLessonType.type : "video",
      completed: lesson.progress?.status === "completed",
      locked: lesson.locked ?? false,
      lockReason: lesson.lock_reason ?? null,
      lastPositionSeconds: lesson.progress?.last_position_seconds ?? 0,
      // KHÔNG dùng `lesson.duration` cho bất kỳ phép tính nào (Q3) — dự phòng
      // thô từ phút (kém chính xác tối đa 59s); bài ĐANG XEM ưu tiên giây thật
      // từ lesson content (threaded qua prop `durationSeconds` ở VideoLessonContent).
      durationSeconds: lesson.duration_minutes ? lesson.duration_minutes * 60 : undefined,
      // BLOCKER review vòng 1 (#4): trước đây không gán field này nên
      // `currentLesson?.subtitleUrl` luôn `undefined`. Nguồn AUTHORITATIVE là
      // lesson content (`lessonVideo?.subtitle_url`, quyết định Q1) vì đó là
      // nơi backend Phase 1 trả lại sau khi ghi qua `PUT /lessons/:id`; giữ
      // field này ở đây làm dự phòng nếu curriculum cũng trả kèm.
      subtitleUrl: lesson.subtitle_url ?? null,
    })),
  }));
}

// Nhãn tiếng Việt cho `level`/`language` thô từ API (QA 260927 student P3 — trộn
// tiếng Anh "intermediate"/"vi" trong UI tiếng Việt của trang học).
const LEVEL_LABELS_VI: Record<string, string> = {
  beginner: "Cơ bản",
  intermediate: "Trung cấp",
  advanced: "Nâng cao",
};
const LANGUAGE_LABELS_VI: Record<string, string> = {
  vi: "Tiếng Việt",
  en: "Tiếng Anh",
};

function mapApiCourseToPlayerCourse(
  course: ApiCourse,
  sections: Section[],
  currentLessonType?: { lessonId: string; type: PlayerLesson["type"]; actualSeconds?: number | null }
): PlayerCourse {
  return {
    id: course.id,
    title: course.title,
    slug: course.slug ?? "",
    description: course.description ?? course.short_description ?? "",
    instructor: {
      name: course.instructor?.name ?? "Giảng viên",
      avatar: course.instructor?.avatar,
      title: course.instructor?.title ?? "",
      rating: Number(course.instructor?.rating ?? 0),
      studentCount: course.instructor?.student_count ?? 0,
      courseCount: course.instructor?.course_count ?? 0,
    },
    rating: Number(course.average_rating ?? 0),
    reviewCount: course.total_reviews ?? 0,
    level: course.level ? (LEVEL_LABELS_VI[course.level] ?? course.level) : "",
    language: course.language
      ? (LANGUAGE_LABELS_VI[course.language] ?? course.language)
      : "Tiếng Việt",
    chapters: mapSectionsToChapters(sections, currentLessonType),
    resources: [],
    reviews: [],
  };
}

/** Bài này có bị khoá trong curriculum THÔ không (trước khi map sang PlayerLesson). */
function isLessonLockedInSections(sections: Section[], lessonId: string): boolean {
  return sections.some((s) => s.lessons?.some((l) => l.id === lessonId && l.locked === true));
}

/**
 * Nguồn XÁC THỰC cho "bài học có tồn tại trong khoá không": dựa vào curriculum THÔ (`sections`)
 * chứ KHÔNG phải PlayerCourse đã map — bản map chỉ giữ các bài đã mở (`locked === false`), nên
 * một bài CÓ THẬT nhưng đang khoá sẽ vắng mặt ở đó (xem mapSectionsToChapters).
 *
 * QA S8: URL bài học sai (course/lesson id không tồn tại) trước đây render HTTP 200 kèm thông báo
 * lỗi inline. Giờ trả 404 thật qua `notFound()`.
 */
function lessonExistsInSections(sections: Section[], lessonId: string): boolean {
  return sections.some((s) => s.lessons?.some((l) => l.id === lessonId));
}

function getLessonById(course: PlayerCourse, lessonId: string): PlayerLesson | undefined {
  for (const chapter of course.chapters) {
    const lesson = chapter.lessons.find((l) => l.id === lessonId);
    if (lesson) return lesson;
  }
  return undefined;
}

function getNextLesson(course: PlayerCourse, lessonId: string): PlayerLesson | undefined {
  const allLessons = course.chapters.flatMap((ch) => ch.lessons);
  const idx = allLessons.findIndex((l) => l.id === lessonId);
  return idx < allLessons.length - 1 ? allLessons[idx + 1] : undefined;
}

function findRawLesson(sections: Section[], lessonId: string): Lesson | undefined {
  for (const s of sections) {
    const found = s.lessons?.find((l) => l.id === lessonId);
    if (found) return found;
  }
  return undefined;
}

// ─── Sub-components ─────────────────────────────────────────────────────────

function VideoLessonContent({
  videoSrc,
  videoUnavailableMessage,
  onSourceExpired,
  currentLesson,
  course,
  next,
  courseSlug,
  isLoading,
  subtitleUrl,
  durationSeconds,
  onMediaDuration,
  studentCount,
  lessonQuizzes,
  onProgress,
  companionArticle,
}: {
  videoSrc: string | null;
  /** Lý do chưa phát được (vd video đang được xử lý) — hiện thay cho "Video không khả dụng". */
  videoUnavailableMessage?: string | null;
  /** Xin URL video ký mới khi URL hiện tại hết hạn (403). */
  onSourceExpired?: () => Promise<string | null | undefined>;
  currentLesson: PlayerLesson | undefined;
  course: PlayerCourse;
  next: PlayerLesson | undefined;
  courseSlug: string;
  isLoading?: boolean;
  /** Giây thật từ lesson content (Q3) — ưu tiên hơn ước lượng từ `duration_minutes`. */
  durationSeconds?: number;
  /** Báo độ dài media thật khi video nạp metadata (QA-A-17 — mục lục hiện đúng thời lượng). */
  onMediaDuration?: (seconds: number) => void;
  /** Contract §4 — nguồn authoritative là lesson content (quyết định Q1). */
  subtitleUrl?: string | null;
  /** Số học viên của KHOÁ (`course.total_students`), không phải của giảng viên (A8). */
  studentCount: number;
  lessonQuizzes?: Quiz[];
  onProgress?: (progress: LessonProgressResponse) => void;
  /** Bài viết cùng bài với video — hiện dưới video (QA 261010 2d, quan sát 2). */
  companionArticle?: LessonContent;
}) {
  const lessonId = currentLesson?.id ?? "";
  const sectionId = course.chapters.find((ch) =>
    ch.lessons.some((l) => l.id === lessonId)
  )?.id;

  /**
   * Giây hiện tại được giữ trong một state nhỏ ở đây thay vì trong player: player
   * tự quản `currentTime` cho UI của nó, còn panel ghi chú/transcript cần đọc để
   * chọn mốc và cuộn theo cue. `onClockTick` bắn mỗi `timeupdate` nên đây là state
   * nóng — chỉ những component con thật sự đọc nó mới render lại.
   */
  const [currentTime, setCurrentTime] = useState(0);
  const [activeTool, setActiveTool] = useState<StudyToolKey | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [composeToken, setComposeToken] = useState(0);
  const [prefill, setPrefill] = useState<{ text: string; timestampSeconds: number } | null>(null);
  const playerControl = useRef<VideoPlayerHandle | null>(null);

  const seekTo = (seconds: number) => playerControl.current?.seekTo(seconds);

  // G2/G3: đo hành vi xem (contract C1). API chưa có/không khả dụng thì tracker tự tắt im lặng.
  const tracker = useEngagementTracker({ lessonId, enabled: !!videoSrc && !!lessonId });
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const [mediaElement, setMediaElement] = useState<HTMLVideoElement | null>(null);
  const { bindMedia } = tracker;
  const handleMediaElement = useCallback(
    (element: HTMLVideoElement | null) => {
      mediaRef.current = element;
      setMediaElement(element);
      bindMedia(element);
    },
    [bindMedia]
  );
  const rewatchFrom = (seconds: number) => {
    seekTo(seconds);
    void mediaRef.current?.play().catch(() => {});
    mediaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /**
   * Phím tắt thuộc về trang (contract §7): `B` mở ô ghi chú tại giây hiện tại,
   * `N` đóng/mở panel ghi chú. Player đã lo Space/←/→/J/L/↑/↓/</>/C; ở đây chỉ
   * nhận hai phím mà player không biết vì chúng mở UI của trang.
   */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (e.code === "KeyB") {
        e.preventDefault();
        setActiveTool("notes");
        setComposeToken((n) => n + 1);
      } else if (e.code === "KeyN") {
        e.preventDefault();
        setActiveTool((tool) => (tool === "notes" ? null : "notes"));
      } else if (e.code === "Escape") {
        setActiveTool(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    // A7 (QA vòng 2, S-P1-5): pb-40 dưới lg chừa chỗ cho hai nút nổi ("Bài học"
    // bottom-24 + cao ~42px, menu công cụ bên phải) — trước đây chúng đè lên phần
    // cuối trang và không cuộn qua được.
    <div className="flex-1 min-w-0 flex flex-col overflow-y-auto p-3 sm:p-5 pb-40 lg:pb-5 gap-4">
      <div className="rounded-2xl overflow-hidden shadow-sm bg-black aspect-video">
        {isLoading ? (
          <div className="w-full h-full flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-white" />
          </div>
        ) : videoSrc && lessonId ? (
          <HeartbeatVideo
            src={videoSrc}
            lessonId={lessonId}
            courseId={course.id}
            resumeSeconds={resolveResumeSeconds(
              currentLesson?.lastPositionSeconds,
              durationSeconds ?? currentLesson?.durationSeconds
            )}
            subtitleUrl={subtitleUrl ?? currentLesson?.subtitleUrl}
            controlRef={playerControl}
            onProgressChange={onProgress}
            onClockTick={setCurrentTime}
            onDurationChange={onMediaDuration}
            onToggleShortcutsHelp={() => setShortcutsOpen(true)}
            onSourceExpired={onSourceExpired}
            onMediaElement={handleMediaElement}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6 text-center text-white">
            <p>{videoUnavailableMessage ?? "Video không khả dụng"}</p>
          </div>
        )}
      </div>

      <LessonSessionFeedback tracker={tracker} onRewatch={rewatchFrom} />

      {videoSrc && lessonId && (
        <VodAttentionQuiz key={lessonId} lessonId={lessonId} media={mediaElement} onSeek={rewatchFrom} />
      )}

      {lessonId && (
        <LessonStudyTools
          lessonId={lessonId}
          courseId={course.id}
          lessonTitle={currentLesson?.title}
          sectionId={sectionId}
          subtitleUrl={subtitleUrl ?? currentLesson?.subtitleUrl}
          currentTime={currentTime}
          onSeek={seekTo}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          composeToken={composeToken}
          prefill={prefill}
          onPrefillFromTranscript={(next) => {
            setPrefill(next);
            setActiveTool("notes");
          }}
        />
      )}

      {companionArticle && lessonId && (
        <ArticleContentView
          embedded
          lessonId={lessonId}
          courseId={course.id}
          title={companionArticle.title}
          body={companionArticle.article_body}
          readingTimeMinutes={companionArticle.reading_time_minutes}
          completed={!!currentLesson?.completed}
        />
      )}

      <div className="bg-card rounded-2xl shadow-sm px-4 sm:px-6 pt-5 pb-4">
        {/* A7: xếp dọc dưới sm — nút "Bài tiếp theo" shrink-0 cạnh tiêu đề dài
            từng tràn ra ngoài khung ở 390px. */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-foreground break-words">
              {currentLesson?.title ?? "Đang tải bài học..."}
            </h1>
            {/* A8 (QA vòng 2, N8): trước đây hiện "4.8/5.0 · 0 học viên" — điểm
                ghi cứng từ seed và số học viên của GIẢNG VIÊN (API không trả,
                luôn 0). Nay: điểm chỉ hiện khi có đánh giá thật, số học viên là
                của khoá. Bỏ chữ "Cập nhật gần đây" không có dữ liệu nào đứng sau. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-sm text-muted-foreground">
              {course.reviewCount > 0 ? (
                <Badge className="gap-1 whitespace-nowrap bg-muted text-sm font-normal text-muted-foreground dark:bg-muted dark:text-muted-foreground">
                  <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                  <span className="font-medium text-foreground">{course.rating.toFixed(1)}/5</span>
                  <span>({course.reviewCount} đánh giá)</span>
                </Badge>
              ) : (
                <span className="whitespace-nowrap">Chưa có đánh giá</span>
              )}
              <span className="whitespace-nowrap">{studentCount.toLocaleString("vi-VN")} học viên</span>
            </div>
          </div>
          {next && (
            <Button asChild className="h-auto shrink-0 gap-1.5 self-start rounded-full px-5 py-2.5 text-sm shadow-sm">
              <Link href={`/learn/${courseSlug}/${next.id}`}>
                Bài tiếp theo
                <ChevronRight className="w-4 h-4" />
              </Link>
            </Button>
          )}
        </div>
        <div className="mt-4 border-t border-border/70 pt-1">
          <PlayerTabs course={course} lessonQuizzes={lessonQuizzes} lessonId={lessonId} />
        </div>
      </div>

      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
        platform={detectPlatform()}
        extraRows={[FOCUS_MODE_SHORTCUT_ROW]}
      />
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────

export default function CourseLessonPage() {
  const params = useParams<{ courseSlug: string; lessonId: string }>();
  const { courseSlug, lessonId } = params;
  const requestedExerciseID = useSearchParams().get("exercise");
  const router = useRouter();
  const queryClient = useQueryClient();
  const completionAnnouncedRef = useRef(false);
  // G28: ẩn header + mục lục bài (nhớ qua localStorage, phím T / Esc).
  const { focusMode, setFocusMode } = useFocusMode();

  const [activeQuiz, setActiveQuiz] = useState<StartQuizResponse | null>(null);
  // BLOCKER review vòng 1 (#5, quyết định Q5): KHÔNG dựng lại đúng/sai ở
  // client. Sau khi nộp chỉ giữ `attempt_id`, kết quả thật đọc qua
  // `useQuizAttemptDetail` (GET /quizzes/:id/attempts/:attemptId, contract §6).
  const [submittedAttemptId, setSubmittedAttemptId] = useState<string | null>(null);
  // Đang làm bài kiểm tra của bài học (đã bắt đầu, chưa nộp): ẩn trợ lý AI nổi và tắt phím tắt của nó.
  useSuppressAiAssistant(!!activeQuiz && !submittedAttemptId);
  const [quizError, setQuizError] = useState<string | null>(null);

  const {
    data: apiCourse,
    isLoading: courseLoading,
    // S8: cần ĐỐI TƯỢNG lỗi (không phải cờ `isError`) để phân biệt 404
    // (`NotFoundError` do api-client map từ HTTP 404) với lỗi tạm thời.
    error: courseError,
    refetch: refetchCourse,
  } = useCourseBySlug(courseSlug);
  const { data: sections = [], isLoading: sectionsLoading, error: sectionsError } = useSections(apiCourse?.id ?? "");
  // S-P0-4: sidebar bài học phải dùng CÙNG nguồn tiến độ với server (enrollment
  // progress_percentage), không tự tính lại `completed/total` ở client — trước
  // đây gây lệch số % hiển thị so với /courses/[slug] và /my-courses.
  const { data: enrollments = [] } = useMyEnrollments();
  const enrollment = apiCourse
    ? enrollments.find((e) => e.course_id === apiCourse.id)
    : undefined;

  // Bài khoá (contract §2): không fetch content/quiz/HLS trước khi biết mở
  // khoá — review vòng 1 (#9). Tính trực tiếp từ `sections` THÔ (chưa qua
  // `mapApiCourseToPlayerCourse`) vì các hook dưới đây bắt buộc gọi trước mọi
  // early-return (Rules of Hooks), tức trước khi `course`/`currentLesson`
  // dựng xong. Truyền lessonId rỗng để mỗi hook tự vô hiệu hoá qua `enabled`
  // sẵn có của nó — không cần thêm tham số `enabled` mới.
  const isLessonLocked = isLessonLockedInSections(sections, lessonId);
  const { data: lessonContents, isLoading: contentsLoading, refetch: refetchLessonContents } = useLessonContents(
    isLessonLocked ? "" : lessonId
  );
  const lessonVideo = lessonContents?.find((c) => c.type === "video");
  const requestedExercise = lessonContents?.find(content => content.type === "exercise" && content.exercise_id === requestedExerciseID);
  const lessonKind = requestedExercise ? "exercise" : resolveLessonKind(lessonContents);
  const primaryContent = requestedExercise ?? pickPrimaryContent(lessonContents);
  // Bài viết cùng bài với video (video là nội dung chính) — hiện dưới video thay vì biến mất.
  const companionArticle = pickCompanionArticle(lessonContents);

  /**
   * A4: báo hoàn thành khoá đúng MỘT lần — chỉ khi khoá CHƯA hoàn thành lúc mở
   * trang (`completed_at` rỗng). Sau khi hoàn thành, mỗi nhịp heartbeat đều trả
   * `course_completed: true`; không có điều kiện này toast sẽ lặp lại mỗi 10 giây
   * và hiện cả khi học viên xem lại khoá đã xong.
   */
  const courseAlreadyCompleted = !!enrollment?.completed_at;
  const handleLessonProgress = useCallback(
    (progress: LessonProgressResponse) => {
      if (!isCourseCompleted(progress) || courseAlreadyCompleted || completionAnnouncedRef.current) return;
      completionAnnouncedRef.current = true;
      announceCourseCompleted(queryClient, () => router.push("/certificates"));
    },
    [courseAlreadyCompleted, queryClient, router]
  );

  // Quiz hooks
  const { data: quizzes } = useQuizzesByLesson(isLessonLocked ? "" : lessonId);
  // Quiz của bài lấy THEO `quiz_id` của content `quiz` đứng đầu (không phải `quizzes[0]` — một bài có
  // thể có nhiều quiz). Tab Quiz của player bỏ quiz này để nó không hiện hai lần (plan D2).
  const { data: lessonQuiz, isError: lessonQuizError } = useQuiz(lessonKind === "quiz" ? primaryContent?.quiz_id : undefined);
  const tabQuizzes = quizzesForTab(quizzes, lessonContents);
  const startQuizMutation = useStartQuiz();
  const submitQuizMutation = useSubmitQuiz(apiCourse?.id);
  const saveAnswerMutation = useSaveQuizAnswer();
  const {
    data: submittedAttempt,
    isLoading: isLoadingAttemptDetail,
    isError: isAttemptDetailError,
  } = useQuizAttemptDetail(lessonQuiz?.id, submittedAttemptId ?? undefined);

  // Get video upload ID - prefer direct field, fallback to parsing URL
  const videoId = lessonVideo?.video_upload_id ?? extractUploadId(lessonVideo?.video_hls_url);
  // S1: /api/hls/* chỉ phục vụ URL KÝ ngắn hạn do API nội dung bài học cấp (`video_hls_url`).
  const signedQuery = signedQueryOf(lessonVideo?.video_hls_url);
  const {
    data: hlsInfo,
    isLoading: hlsLoading,
    error: hlsInfoError,
  } = useHlsInfo(videoId, signedQuery, true);

  /**
   * Xin URL video ký mới: refetch nội dung bài học rồi lấy lại nguồn phát. Player gọi khi URL bị 403
   * giữa chừng (hết hạn); trang cũng gọi khi `/info` bị 403 lúc mở bài từ cache cũ. Trả `null` nếu
   * bài không còn video/URL ký để player báo lỗi thay vì lặp vô hạn.
   */
  const refreshVideoSource = useCallback(async (): Promise<string | null> => {
    const { data: fresh } = await refetchLessonContents();
    const next = pickVideoSource(fresh?.find((c) => c.type === "video"), true);
    return next.state === "ready" ? next.src : null;
  }, [refetchLessonContents]);

  const infoAuthFailed = hlsInfoError instanceof HlsAuthError;
  const infoRefreshTriedRef = useRef(false);
  useEffect(() => {
    if (!infoAuthFailed || infoRefreshTriedRef.current) return;
    infoRefreshTriedRef.current = true;
    void refreshVideoSource().catch(() => {});
  }, [infoAuthFailed, refreshVideoSource]);

  // QA-A-17: độ dài thật của video (đo khi trình phát nạp metadata), gắn với bài để đổi bài không dùng nhầm số cũ.
  const [mediaDuration, setMediaDuration] = useState<{ lessonId: string; seconds: number } | null>(null);
  const handleMediaDuration = useCallback(
    (seconds: number) => setMediaDuration({ lessonId, seconds }),
    [lessonId]
  );

  const isLoading = courseLoading || sectionsLoading;

  if (isLoading) {
    // Khung chờ đúng bố cục trang học: vùng video + tiêu đề bên trái, danh sách bài bên phải (ẩn dưới lg).
    return (
      <div className="min-h-screen flex flex-col bg-muted/50" role="status" aria-busy="true">
        <span className="sr-only">Đang tải bài học…</span>
        <div className="flex flex-1 overflow-hidden" aria-hidden="true">
          <div className="min-w-0 flex-1 space-y-4 p-3 sm:p-5">
            <Skeleton className="aspect-video w-full rounded-2xl" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton variant="text" className="w-3/4" />
          </div>
          <div className="hidden w-80 shrink-0 space-y-3 border-l bg-card p-4 lg:block">
            <Skeleton className="h-5 w-2/3" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} variant="text" className="w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // S8: khoá không tồn tại (slug sai) -> 404 thật, không render 200 với thông báo lỗi inline.
  // Lỗi KHÁC (mạng/5xx) vẫn là lỗi tạm thời -> băng "thử lại".
  if (courseError) {
    if (courseError instanceof NotFoundError) notFound();
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/50 px-4">
        <LessonLoadError onRetry={() => refetchCourse()} />
      </div>
    );
  }

  // Phí sàn: giảng viên / trung tâm của khoá hết hạn -> backend trả 403 PARTNER_FEE_EXPIRED cho danh sách bài.
  if (isPartnerFeeExpiredError(sectionsError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/50 px-4">
        <PartnerFeeLockedNotice />
      </div>
    );
  }

  if (!apiCourse) notFound();

  const course = mapApiCourseToPlayerCourse(apiCourse, sections, {
    lessonId,
    type: toPlayerLessonType(lessonKind),
    // Độ dài media đo được (đúng nhất) > `duration` của lesson content > ước lượng phút của curriculum.
    actualSeconds:
      (mediaDuration?.lessonId === lessonId ? mediaDuration.seconds : undefined) ?? lessonVideo?.duration,
  });
  const currentLesson = getLessonById(course, lessonId);

  // S8: URL bài học trỏ tới bài KHÔNG có trong curriculum -> 404 thật. Dùng curriculum THÔ
  // (`sections`) vì PlayerCourse đã map chỉ giữ bài đã mở; bài tồn tại nhưng đang khoá vẫn
  // `lessonExistsInSections === true` nên KHÔNG bị 404 (đi vào nhánh LessonLockedNotice).
  if (!currentLesson && !lessonExistsInSections(sections, lessonId)) notFound();

  const next = getNextLesson(course, lessonId);
  const previous = findPreviousLesson(course, lessonId);

  /**
   * Bài chưa mở (contract §2): chặn ngay ở đây, KHÔNG tải video/quiz.
   * Backend cũng trả 403 LESSON_LOCKED cho nội dung bài khoá — chặn ở client chỉ
   * để người học thấy lý do thay vì một khung video trắng.
   */
  const isLocked = currentLesson?.locked === true;
  const lockNotice = isLocked && currentLesson ? (
    <div className="flex-1 flex items-center justify-center p-5">
      <div className="aspect-video w-full max-w-3xl overflow-hidden rounded-2xl">
        <LessonLockedNotice
          lesson={currentLesson}
          courseSlug={courseSlug}
          previousLesson={previous}
        />
      </div>
    </div>
  ) : null;

  // Nguồn phát: URL HLS ký khi HLS đã sẵn sàng. Học viên KHÔNG còn được phát file gốc khi HLS chưa
  // xong (trước đây fallback /video.mp4 công khai) — họ thấy "đang xử lý". Chủ khoá/admin vẫn có
  // `video_url` (file gốc ký) để xem tạm. `/info` lỗi (không phải 403) thì thử phát thẳng URL HLS,
  // player tự báo lỗi nếu không được.
  const hlsReady = hlsInfo ? hlsInfo.hls_ready === true || hlsInfo.status === "ready" : hlsInfoError ? true : undefined;
  const videoSource = pickVideoSource(lessonVideo, videoId ? hlsReady : true);
  const videoSrc = videoSource.state === "ready" ? videoSource.src : null;
  const videoUnavailableMessage =
    videoSource.state === "processing" ? VIDEO_PROCESSING_MESSAGE : null;

  // Chưa tải xong nội dung bài thì chưa biết bài là video / bài viết / bài tập (mặc định rơi vào nhánh video), nên giữ khung chờ
  // thay vì hiện "Video không khả dụng" rồi đổi. Sau đó, bài video còn chờ HLS cũng giữ khung chờ.
  const isVideoLoading =
    contentsLoading || !!(lessonVideo && videoId && (hlsLoading || videoSource.state === "checking"));

  // Không có số "bài tập" cấp khoá học từ API: đếm trên `course.chapters` chỉ thấy loại của những bài đã tải
  // nội dung nên số nhảy theo bài đang mở và lệch trang /exercises (QA3 Q16). Không truyền `exerciseCount`
  // cho header → ẩn huy hiệu thay vì hiện số sai.

  // Start quiz attempt
  const handleStartQuiz = async () => {
    if (!lessonQuiz?.id) {
      setQuizError("Không tìm thấy bài kiểm tra cho bài học này.");
      return;
    }
    try {
      setQuizError(null);
      const response = await startQuizMutation.mutateAsync({ quizId: lessonQuiz.id });
      setActiveQuiz(response);
    } catch {
      // Không in thẳng err.message (thông điệp tiếng Anh của backend) ra UI.
      setQuizError("Không bắt đầu được bài kiểm tra. Vui lòng thử lại.");
    }
  };

  /**
   * Nộp bài quiz nhúng trong bài học (API format).
   *
   * BLOCKER review vòng 1 (#5): bản trước dựng lại đúng/sai ở CLIENT bằng
   * `ans.is_correct` qua `as any` — field đó không tồn tại trên
   * `AttemptAnswer` (`quiz.service.ts`), nên `correctIds` luôn rỗng và mọi câu
   * bị chấm sai. Giờ chỉ lưu `attempt_id`; `useQuizAttemptDetail` đọc đúng/sai
   * + giải thích thật từ server, đúng contract §6 ("kết quả đọc từ server").
   */
  const handleQuizSubmitApi = async (
    answers: Record<string, string> | Array<{ question_id: string; selected_answer_ids?: string[] }>
  ) => {
    if (!lessonQuiz?.id || !activeQuiz) return;

    if (!Array.isArray(answers)) {
      // `apiQuiz` (StartQuizResponse) luôn gọi onSubmit với mảng — nhánh
      // Record chỉ tồn tại cho định dạng demo cũ của QuizLessonContent. Nộp
      // mảng rỗng trong im lặng ở đây sẽ mất trắng lần làm của học viên.
      setQuizError("Không đọc được câu trả lời. Vui lòng thử lại, đừng đóng trang.");
      return;
    }

    try {
      const result = await submitQuizMutation.mutateAsync({
        quizId: lessonQuiz.id,
        data: { answers },
      });
      setSubmittedAttemptId(result.id || activeQuiz.attempt_id);

    } catch (err: unknown) {
      setQuizError(err instanceof Error ? err.message : "Không nộp được bài. Câu trả lời vẫn được lưu tạm, hãy thử nộp lại.");
      return false;
    }
  };

  /** id → chữ đáp án, lấy từ đề đã tải (không lộ đáp án đúng — chỉ có chữ). */
  const quizAnswerText = new Map(
    (activeQuiz?.questions ?? []).flatMap((q) => q.answers.map((a) => [a.id, a.answer_text] as const))
  );

  // Save answer in progress (auto-save)
  const handleSaveAnswer = (questionId: string, answerIds: string[]) => {
    if (!activeQuiz?.attempt_id) return;
    saveAnswerMutation.mutate({
      attemptId: activeQuiz.attempt_id,
      questionId,
      selectedAnswerIds: answerIds,
    });
  };

  // Reset quiz to try again
  const handleRetryQuiz = () => {
    setActiveQuiz(null);
    setSubmittedAttemptId(null);
    setQuizError(null);
  };

  const renderContent = () => {
    if (lockNotice) return lockNotice;

    // Quiz lesson — loại bài lấy từ lesson content, không phải `lesson.type` (curriculum không trả).
    if (lessonKind === "quiz") {
      // Đã nộp — đọc kết quả THẬT từ server, không dựng lại ở client (§6).
      if (submittedAttemptId) {
        if (isLoadingAttemptDetail) {
          return (
            <div className="flex-1 flex items-center justify-center p-5">
              <Loader2 className="w-6 h-6 animate-spin text-primary-500" />
            </div>
          );
        }
        if (isAttemptDetailError || !submittedAttempt) {
          return (
            <div className="flex-1 flex items-center justify-center p-5">
              <LessonLoadError onRetry={handleRetryQuiz} />
            </div>
          );
        }
        const percentage = submittedAttempt.percentage ?? 0;
        const attemptSummary = summarizeAttempt(submittedAttempt.answers, activeQuiz?.questions);
        return (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="bg-card rounded-2xl shadow-sm p-6 space-y-1">
              <h2 className="text-xl font-bold text-foreground">
                {submittedAttempt.is_passed ? "Bạn đã đạt bài kiểm tra này" : "Bạn chưa đạt bài kiểm tra này"}
              </h2>
              <p className="text-sm text-muted-foreground">
                Điểm: {Math.round(percentage)}% · Đúng {attemptSummary.correct}/{attemptSummary.total} câu
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={handleRetryQuiz}
                className="mt-3 h-auto border-blue-200 px-4 py-2 text-sm text-blue-600 hover:bg-blue-50 dark:border-blue-500/30 dark:text-blue-400 dark:hover:bg-blue-500/10"
              >
                Làm lại
              </Button>
            </div>
            <QuizAttemptReview
              answers={submittedAttempt.answers}
              answerText={quizAnswerText}
              questions={activeQuiz?.questions}
              answersHidden={submittedAttempt.answers_hidden === true}
            />
          </div>
        );
      }

      // Quiz in progress (API mode)
      if (activeQuiz) {
        return (
          <QuizLessonContent
            apiQuiz={activeQuiz}
            onSubmit={handleQuizSubmitApi}
            onSaveAnswer={handleSaveAnswer}
            isSubmitting={submitQuizMutation.isPending}
            // Bài học bắt đầu không gửi mode, backend mặc định "official".
            mode={activeQuiz.mode ?? "official"}
          />
        );
      }

      // Quiz start screen
      return (
        <div className="flex-1 overflow-y-auto p-5 flex items-center justify-center">
          <div className="text-center bg-card rounded-2xl shadow-sm p-8 max-w-md">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 dark:bg-blue-500/15">
              <svg className="w-8 h-8 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2">
              {lessonQuiz?.title || primaryContent?.title || "Bài kiểm tra"}
            </h2>
            {lessonQuiz?.description && (
              <p className="text-muted-foreground mb-4">{lessonQuiz.description}</p>
            )}
            <div className="flex flex-col gap-2 text-sm text-muted-foreground mb-6">
              {lessonQuiz?.time_limit_minutes ? (
                <span>Thời gian: {lessonQuiz.time_limit_minutes} phút</span>
              ) : null}
              {lessonQuiz?.max_attempts ? (
                <span>Số lần làm tối đa: {lessonQuiz.max_attempts}</span>
              ) : null}
            </div>
            {(quizError || lessonQuizError) && (
              <p className="text-red-500 text-sm mb-4">
                {quizError ?? "Không tải được bài kiểm tra này. Vui lòng tải lại trang."}
              </p>
            )}
            <Button
              type="button"
              onClick={handleStartQuiz}
              disabled={!lessonQuiz}
              isLoading={startQuizMutation.isPending}
              loadingText="Đang tải..."
              className="h-auto px-6 py-3"
            >
              Bắt đầu làm bài
            </Button>
            {/* Trang riêng (contract §6): cùng bài quiz, thêm chế độ luyện tập
                không tính điểm — link từ curriculum qua GET /lessons/:id/quizzes
                đã fetch ở trên (`lessonQuiz`). */}
            {lessonQuiz?.id && (
              <Link
                href={`/quizzes/${lessonQuiz.id}`}
                className="mt-3 block text-sm text-blue-600 hover:underline dark:text-blue-400"
              >
                Mở trang làm bài riêng (có chế độ luyện tập)
              </Link>
            )}
          </div>
        </div>
      );
    }

    // Bài viết (content `article`): hiển thị nội dung đã sanitize + "Đánh dấu đã đọc".
    if (lessonKind === "article" && currentLesson) {
      return (
        <div className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-5 pb-40 lg:pb-5 space-y-4">
          <ArticleContentView
            lessonId={lessonId}
            courseId={course.id}
            title={currentLesson.title}
            body={primaryContent?.article_body}
            readingTimeMinutes={primaryContent?.reading_time_minutes}
            completed={currentLesson.completed}
            onProgress={handleLessonProgress}
          />
          {next && (
            <Button asChild className="h-auto gap-1.5 rounded-full px-5 py-2.5 text-sm shadow-sm">
              <Link href={`/learn/${courseSlug}/${next.id}`}>
                Bài tiếp theo
                <ChevronRight className="w-4 h-4" />
              </Link>
            </Button>
          )}
          <div className="bg-card rounded-2xl shadow-sm px-4 sm:px-6 pb-4">
            <PlayerTabs course={course} lessonQuizzes={tabQuizzes} lessonId={lessonId} />
          </div>
        </div>
      );
    }

    // Bài không có video: bài tập / buổi live (A2) — xem resolveLessonKind.
    if ((lessonKind === "exercise" || lessonKind === "livestream") && currentLesson) {
      const rawLesson = findRawLesson(sections, lessonId);
      const livestreamContent = lessonContents?.find((c) => c.type === "livestream");
      return (
        <div className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-5 pb-40 lg:pb-5 space-y-4">
          {lessonKind === "exercise" && primaryContent?.exercise_id ? (
            <LessonCodeWorkspace key={primaryContent.exercise_id} lessonId={lessonId} exerciseId={primaryContent.exercise_id}
              courseId={course.id} courseSlug={courseSlug} completed={currentLesson.completed} onProgress={handleLessonProgress} contentId={primaryContent.id} />
          ) : <NonVideoLessonContent
            kind={lessonKind}
            lessonId={lessonId}
            courseId={course.id}
            courseSlug={courseSlug}
            title={currentLesson.title}
            description={rawLesson?.description}
            completed={currentLesson.completed}
            livestreamHref={livestreamContent ? resolveLivestreamRoomHref(livestreamContent) : null}
            onProgress={handleLessonProgress}
          />}
          {next && (
            <Button asChild className="h-auto gap-1.5 rounded-full px-5 py-2.5 text-sm shadow-sm">
              <Link href={`/learn/${courseSlug}/${next.id}`}>
                Bài tiếp theo
                <ChevronRight className="w-4 h-4" />
              </Link>
            </Button>
          )}
        </div>
      );
    }

    // Default — video lesson
    return (
      <VideoLessonContent
        videoSrc={videoSrc}
        currentLesson={currentLesson}
        course={course}
        next={next}
        courseSlug={courseSlug}
        isLoading={isVideoLoading}
        videoUnavailableMessage={videoUnavailableMessage}
        onSourceExpired={refreshVideoSource}
        subtitleUrl={lessonVideo?.subtitle_url}
        durationSeconds={lessonVideo?.duration}
        onMediaDuration={handleMediaDuration}
        studentCount={apiCourse.total_students ?? 0}
        lessonQuizzes={tabQuizzes}
        onProgress={handleLessonProgress}
        companionArticle={companionArticle}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-muted/50" data-focus-mode={focusMode ? "on" : "off"}>
      {focusMode ? (
        <FocusModeExitButton onExit={() => setFocusMode(false)} />
      ) : (
        <PlayerHeader
          courseTitle={course.title}
          courseSlug={courseSlug}
          courseId={course.id}
          instructorId={apiCourse?.instructor_id}
          onEnterFocusMode={() => setFocusMode(true)}
        />
      )}

      <div className="flex-1 flex overflow-hidden">
        {renderContent()}

        {!focusMode && (
          <PlayerLessonSidebar
            chapters={course.chapters}
            currentLessonId={lessonId}
            courseSlug={courseSlug}
            serverProgressPct={enrollment?.progress_percentage}
          />
        )}
      </div>


    </div>
  );
}
