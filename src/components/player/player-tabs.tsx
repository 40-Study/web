"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Download, ExternalLink, FileText, Link as LinkIcon, ClipboardCheck, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCourseReviews } from "@/hooks/queries/use-reviews";
import type { PlayerCourse, PlayerResource } from "@/types/course-player";
import type { Quiz } from "@/services/quiz.service";
import { LessonReviewsPanel } from "./lesson-reviews-panel";
import { LessonAttachmentsPanel } from "./lesson-attachments-panel";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { courseLevelLabel } from "@/lib/course-level";

interface PlayerTabsProps {
  course: PlayerCourse;
  /**
   * Quiz gắn với bài đang học (`GET /lessons/:id/quizzes`) — A3, QA vòng 2
   * (N16). Trước đây trang không truyền gì vào đây nên tab Quiz luôn "chưa có
   * câu hỏi" kể cả khi bài có quiz thật.
   */
  lessonQuizzes?: Quiz[];
  /**
   * Bài đang học (G29): có thì tab "Tài liệu học tập" đọc tài liệu đính kèm THẬT của bài
   * (`GET /lessons/:id/attachments`) thay vì `course.resources` (trang học luôn truyền rỗng).
   */
  lessonId?: string;
}

// A5 (QA vòng 2, N7): bỏ tab "Hỏi & Đáp" giữ chỗ ("sẽ sớm ra mắt") — trang học
// đã có panel Hỏi đáp THẬT trong thanh công cụ học tập (LessonStudyTools).
type TabKey = "overview" | "resources" | "quiz" | "reviews";

function ResourceIcon({ type }: { type: PlayerResource["type"] }) {
  switch (type) {
    case "pdf":
      return <FileText className="w-5 h-5 text-red-500" />;
    case "zip":
      return <Download className="w-5 h-5 text-blue-500" />;
    case "link":
      return <LinkIcon className="w-5 h-5 text-green-500" />;
  }
}

/**
 * Hàng tab cuộn ngang (S-P1-5) nhưng không có dấu hiệu nào báo còn tab bên phải: "Đánh giá (n)" nằm ngoài khung ở 390px
 * trông như không tồn tại (QA7 S7-10). Hook cho biết còn nội dung bị cắt ở mép phải để vẽ vệt mờ báo hiệu.
 */
function useHasMoreToRight() {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const update = useCallback(() => {
    const el = ref.current;
    if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);
  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);
  return { ref, more, update };
}

export interface PlayerTabsHandle {
  switchToExercises: () => void;
}

/** Light-themed tabs below the video */
export const PlayerTabs = forwardRef<PlayerTabsHandle, PlayerTabsProps>(
  function PlayerTabs({ course, lessonQuizzes = [], lessonId }, ref) {
    const [activeTab, setActiveTab] = useState<TabKey>("overview");
    // Số đánh giá THẬT (A5) — cùng query key với LessonReviewsPanel nên chỉ gọi API một lần.
    const reviewsQuery = useCourseReviews(course.id);
    const reviewTotal = reviewsQuery.data?.total;

    useImperativeHandle(ref, () => ({
      switchToExercises: () => setActiveTab("quiz"),
    }));

    const tabs: { key: TabKey; label: string }[] = [
      { key: "overview", label: "Tổng quan" },
      { key: "resources", label: "Tài liệu học tập" },
      { key: "quiz", label: lessonQuizzes.length > 0 ? `Quiz (${lessonQuizzes.length})` : "Quiz" },
      { key: "reviews", label: reviewTotal !== undefined ? `Đánh giá (${reviewTotal})` : "Đánh giá" },
    ];

    const { ref: tabsRef, more: moreTabs, update: updateMoreTabs } = useHasMoreToRight();
    // Nhãn đổi độ rộng khi số đánh giá/quiz tải xong: đo lại.
    const tabsKey = tabs.map((t) => t.label).join("|");
    useEffect(() => updateMoreTabs(), [updateMoreTabs, tabsKey]);

    return (
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabKey)} className="mt-4">
        {/* Tab navigation — cuộn ngang trên mobile (S-P1-5): 5 tab (kể cả nhãn
            dài "Đánh giá (N)"/"Hỏi & Đáp") vỡ chữ dọc ở 390px nếu để flex co lại.
            S7-10: vệt mờ ở mép phải khi còn tab bị cắt, để biết còn cuộn được. */}
        <div className="relative">
          <TabsList
            ref={tabsRef}
            onScroll={updateMoreTabs}
            className="flex h-auto w-full justify-start gap-0 overflow-x-auto whitespace-nowrap rounded-none border-b border-border bg-transparent p-0"
          >
            {tabs.map((tab) => (
              <TabsTrigger
                key={tab.key}
                value={tab.key}
                className="-mb-px shrink-0 rounded-none border-b-2 border-transparent bg-transparent px-3 py-2.5 text-sm text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=active]:border-primary-500 data-[state=active]:bg-transparent data-[state=active]:text-primary-600 data-[state=active]:shadow-none sm:px-5"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {moreTabs && (
            <div
              aria-hidden="true"
              data-testid="player-tabs-more"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent"
            />
          )}
        </div>

        {/* Tab content */}
        <div>
          <TabsContent value="overview" className="mt-0 py-5">
            <div className="space-y-5">
              <div className="text-sm text-muted-foreground leading-relaxed" dangerouslySetInnerHTML={{ __html: sanitizeHtml(course.description) }} />

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-muted/50 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Trình độ</p>
                  <p className="text-sm font-medium text-foreground">{courseLevelLabel(course.level)}</p>
                </div>
                <div className="bg-muted/50 rounded-lg p-4">
                  <p className="text-xs text-muted-foreground mb-1">Ngôn ngữ</p>
                  <p className="text-sm font-medium text-foreground">{course.language}</p>
                </div>
              </div>

              {/* Instructor */}
              <div>
                <h3 className="font-semibold text-foreground mb-3">Giảng viên</h3>
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center shrink-0 dark:bg-primary-500/15">
                    <span className="text-primary-600 font-semibold text-lg dark:text-primary-400">
                      {course.instructor.name.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-foreground">{course.instructor.name}</p>
                    <p className="text-sm text-muted-foreground">{course.instructor.title}</p>
                    {/* A8: API khoá học không trả rating/số học viên/số khoá của giảng
                        viên — trước đây hiện "0 ★ · 0 học viên · 0 khoá học". Chỉ hiện số có thật. */}
                    <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                      {course.instructor.rating > 0 && <span>{course.instructor.rating} ★</span>}
                      {course.instructor.studentCount > 0 && (
                        <span>{course.instructor.studentCount.toLocaleString("vi-VN")} học viên</span>
                      )}
                      {course.instructor.courseCount > 0 && <span>{course.instructor.courseCount} khoá học</span>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="quiz" className="mt-0 py-5">
            <div className="space-y-2">
              {lessonQuizzes.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">Bài học này chưa có bài kiểm tra.</p>
              ) : (
                lessonQuizzes.map((quiz) => (
                  <Link
                    key={quiz.id}
                    href={`/quizzes/${quiz.id}`}
                    className="flex items-center gap-3 p-3 border border-border rounded-lg hover:border-primary-300 hover:bg-primary-50 transition-colors dark:hover:border-primary-500/30 dark:hover:bg-primary-500/10"
                  >
                    <ClipboardCheck className="w-5 h-5 text-primary-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground break-words">{quiz.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {[
                          quiz.time_limit_minutes ? `${quiz.time_limit_minutes} phút` : null,
                          quiz.max_attempts ? `Tối đa ${quiz.max_attempts} lần làm` : null,
                          quiz.pass_percentage ? `Đạt từ ${Math.round(Number(quiz.pass_percentage))}%` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Bài kiểm tra"}
                      </p>
                    </div>
                    <span className="text-sm font-medium text-primary-600 shrink-0 flex items-center dark:text-primary-400">
                      Làm bài
                      <ChevronRight className="w-4 h-4" />
                    </span>
                  </Link>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="resources" className="mt-0 py-5">
            {lessonId ? (
              <LessonAttachmentsPanel lessonId={lessonId} />
            ) : (
            <div className="space-y-3">
              {course.resources.length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có tài liệu học tập.</p>
              ) : (
                course.resources.map((resource) => (
                  <a
                    key={resource.id}
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-3 border border-border rounded-lg hover:border-primary-300 hover:bg-primary-50 transition-colors group dark:hover:border-primary-500/30 dark:hover:bg-primary-500/10"
                  >
                    <ResourceIcon type={resource.type} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{resource.title}</p>
                      {resource.size && (
                        <p className="text-xs text-muted-foreground">{resource.size}</p>
                      )}
                    </div>
                    <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary-500 shrink-0" />
                  </a>
                ))
              )}
            </div>
            )}
          </TabsContent>

          <TabsContent value="reviews" className="mt-0 py-5">
            <LessonReviewsPanel
              courseId={course.id}
              data={reviewsQuery.data}
              isLoading={reviewsQuery.isLoading}
              isError={reviewsQuery.isError}
            />
          </TabsContent>
        </div>
      </Tabs>
    );
  }
);
