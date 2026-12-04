"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ChevronUp,
  ChevronDown,
  CheckCircle,
  PlayCircle,
  Clock,
  HelpCircle,
  Code,
  FileText,
  Lock,
  List,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { sanitizeHtml } from "@/lib/sanitize-html";
import type { PlayerChapter, PlayerLesson } from "@/types/course-player";

/** Lesson content section for table of contents */
export interface LessonContentSection {
  id: string;
  title: string;
  children?: LessonContentSection[];
}

/** Lesson content data */
export interface LessonContentData {
  title: string;
  lastUpdated: string;
  readingTime: string;
  sections: LessonContentSection[];
  content: string; // HTML or markdown content
}

interface PlayerLessonSidebarProps {
  chapters: PlayerChapter[];
  currentLessonId: string;
  courseSlug: string;
  className?: string;
  /** Optional callback for demo/preview mode - when provided, clicks update state instead of navigating */
  onSelectLesson?: (lessonId: string) => void;
  /** Lesson content data for "Nội dung bài học" tab */
  lessonContent?: LessonContentData;
  /**
   * `%` tiến độ khoá học từ SERVER (`enrollment.progress_percentage`, contract
   * §2) — nguồn DUY NHẤT hiển thị "Tiến độ: N%" (S-P0-4). KHÔNG tự tính lại từ
   * `chapters` ở client: trước đây gây lệch số % so với /courses/[slug] và
   * /my-courses (2 nguồn số khác nhau cho cùng một khoá). `undefined` khi
   * enrollment chưa tải xong -> hiển thị 0% tạm thời rồi tự cập nhật.
   */
  serverProgressPct?: number;
}

/** Numbered circle icon for each lesson in the sidebar with micro-interactions */
function LessonStatusIcon({ lesson, index, isCurrent }: { lesson: PlayerLesson; index: number; isCurrent: boolean }) {
  if (lesson.completed) {
    return (
      <div
        className={cn(
          "w-8 h-8 rounded-full bg-green-500 flex items-center justify-center shrink-0",
          "animate-bounce-in" // Bounce animation on completion
        )}
      >
        <CheckCircle className="w-4 h-4 text-white" />
      </div>
    );
  }
  if (isCurrent) {
    return (
      <div className="w-8 h-8 rounded-full bg-primary-500 flex items-center justify-center shrink-0 animate-pulse">
        <PlayCircle className="w-4 h-4 text-white" />
      </div>
    );
  }
  if (lesson.locked) {
    return (
      <div className="w-8 h-8 rounded-full bg-muted-foreground/20 flex items-center justify-center shrink-0">
        <span className="text-xs font-medium text-muted-foreground">{index + 1}</span>
      </div>
    );
  }
  return (
    <div className="w-8 h-8 rounded-full border-2 border-input flex items-center justify-center shrink-0 transition-all hover:border-primary-300 hover:scale-105 dark:hover:border-primary-500/30">
      <span className="text-xs font-medium text-muted-foreground">{index + 1}</span>
    </div>
  );
}

/** Sub-items under current lesson (quiz, exercise) */
function LessonSubItems({ chapter, currentLessonId }: { chapter: PlayerChapter; currentLessonId: string }) {
  const currentLesson = chapter.lessons.find((l) => l.id === currentLessonId);
  if (!currentLesson) return null;

  // Show quiz/exercise sub-items for the current lesson's chapter context
  const subItems = chapter.lessons.filter(
    (l) => (l.type === "quiz" || l.type === "exercise") && l.id !== currentLessonId
  );
  if (subItems.length === 0) return null;

  return (
    <div className="ml-14 space-y-1.5 pb-2">
      {subItems.map((item) => (
        <div key={item.id} className="flex items-center gap-2 text-xs text-muted-foreground">
          {item.type === "quiz" ? (
            <HelpCircle className="w-3.5 h-3.5 text-muted-foreground" />
          ) : (
            <Code className="w-3.5 h-3.5 text-muted-foreground" />
          )}
          <span>{item.type === "quiz" ? "Quiz" : "Thực hành"}: {item.title.replace(/^(Bài tập:|Quiz:)\s*/, "")}</span>
        </div>
      ))}
    </div>
  );
}

type SidebarTab = "progress" | "content";

/** Table of contents component */
function TableOfContents({
  sections,
  activeSection,
  onSectionClick,
}: {
  sections: LessonContentSection[];
  activeSection: string;
  onSectionClick: (sectionId: string) => void;
}) {
  return (
    <div className="space-y-1">
      {sections.map((section) => (
        <div key={section.id}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onSectionClick(section.id)}
            className={cn(
              "h-auto w-full justify-start whitespace-normal px-3 py-2 text-left text-sm",
              activeSection === section.id
                ? "bg-primary-50 text-primary-600 hover:bg-primary-50 dark:bg-primary-500/10 dark:text-primary-400 dark:hover:bg-primary-500/10"
                : "font-normal text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            )}
          >
            {section.title}
          </Button>
          {section.children && section.children.length > 0 && (
            <div className="ml-4 mt-1 space-y-1">
              {section.children.map((child) => (
                <Button
                  key={child.id}
                  type="button"
                  variant="ghost"
                  onClick={() => onSectionClick(child.id)}
                  className={cn(
                    "h-auto w-full justify-start whitespace-normal px-3 py-1.5 text-left text-sm",
                    activeSection === child.id
                      ? "text-primary-600 dark:text-primary-400"
                      : "font-normal text-muted-foreground hover:text-foreground"
                  )}
                >
                  • {child.title}
                </Button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Lesson content view */
function LessonContentView({ content }: { content: LessonContentData }) {
  const [activeSection, setActiveSection] = useState(content.sections[0]?.id || "");
  const [isTocCollapsed, setIsTocCollapsed] = useState(false);

  return (
    <div className="flex h-full">
      {/* Table of Contents */}
      <div
        className={cn(
          "border-r border-border shrink-0 overflow-y-auto transition-all duration-300",
          isTocCollapsed ? "w-10" : "w-[160px]"
        )}
      >
        {isTocCollapsed ? (
          // Collapsed state - just show expand button
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIsTocCollapsed(false)}
            className="h-full w-full items-start justify-center rounded-none pt-4 hover:bg-muted/50"
            title="Mở rộng mục lục"
            aria-label="Mở rộng mục lục"
          >
            <ChevronDown className="w-4 h-4 text-muted-foreground rotate-[-90deg]" />
          </Button>
        ) : (
          // Expanded state
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                MỤC LỤC
              </p>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsTocCollapsed(true)}
                className="h-6 w-6 rounded"
                title="Thu gọn mục lục"
                aria-label="Thu gọn mục lục"
              >
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground rotate-90" />
              </Button>
            </div>
            <TableOfContents
              sections={content.sections}
              activeSection={activeSection}
              onSectionClick={setActiveSection}
            />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 p-5 overflow-y-auto">
        <h2 className="text-lg font-bold text-foreground leading-tight">
          {content.title}
        </h2>
        <p className="text-xs text-muted-foreground mt-2">
          Cập nhật lần cuối: {content.lastUpdated} • {content.readingTime} đọc
        </p>

        {/* Rendered content */}
        <div
          className="mt-5 prose prose-sm prose-gray max-w-none
            prose-headings:text-gray-900 prose-headings:font-bold
            prose-h2:text-base prose-h2:mt-6 prose-h2:mb-3
            prose-p:text-gray-600 prose-p:leading-relaxed
            prose-code:bg-gray-900 prose-code:text-gray-100 prose-code:px-3 prose-code:py-2 prose-code:rounded-lg prose-code:text-xs
            prose-pre:bg-gray-900 prose-pre:rounded-lg prose-pre:overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(content.content) }}
        />
      </div>
    </div>
  );
}

interface SidebarPanelProps {
  chapters: PlayerChapter[];
  currentLessonId: string;
  courseSlug: string;
  onSelectLesson?: (lessonId: string) => void;
  lessonContent?: LessonContentData;
  progressPct: number;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  expandedChapters: string[];
  onToggleChapter: (chapterId: string) => void;
  /** Bấm một bài (điều hướng) — dùng để đóng ngăn kéo mobile. */
  onNavigate?: () => void;
}

/** Thân sidebar (tab + nội dung), dùng chung cho cột desktop và ngăn kéo mobile. */
function SidebarPanel({
  chapters,
  currentLessonId,
  courseSlug,
  onSelectLesson,
  lessonContent,
  progressPct,
  activeTab,
  onTabChange,
  expandedChapters,
  onToggleChapter,
  onNavigate,
}: SidebarPanelProps) {
  const totalLessons = chapters.reduce((acc, ch) => acc + ch.lessons.length, 0);
  const completedLessons = chapters.reduce(
    (acc, ch) => acc + ch.lessons.filter((l) => l.completed).length,
    0
  );

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => onTabChange(v as SidebarTab)}
      className="flex min-h-0 flex-1 flex-col"
    >
      {/* Tabs. Trong Sheet (mobile, có onNavigate) chừa chỗ bên phải cho nút đóng của Sheet. */}
      <TabsList
        className={cn(
          "h-auto w-full shrink-0 justify-stretch rounded-none border-b border-border bg-transparent p-0",
          onNavigate && "pr-12"
        )}
      >
        <SidebarTabTrigger value="progress">Tiến trình bài học</SidebarTabTrigger>
        <SidebarTabTrigger value="content">Nội dung bài học</SidebarTabTrigger>
      </TabsList>

      {/* Tab Content */}
      <TabsContent value="content" className="mt-0 min-h-0 flex-1 flex flex-col data-[state=inactive]:hidden">
        {lessonContent ? (
          <LessonContentView content={lessonContent} />
        ) : (
          <div className="flex-1 flex items-center justify-center p-5">
            <p className="text-sm text-muted-foreground text-center">
              Chưa có nội dung bài học.
            </p>
          </div>
        )}
      </TabsContent>

      <TabsContent value="progress" className="mt-0 min-h-0 flex-1 flex flex-col data-[state=inactive]:hidden">
        {/* Progress header */}
        <div className="p-5 border-b border-border shrink-0">
          <h2 className="font-bold text-base text-foreground">Lộ trình học tập</h2>
          <div className="mt-3 h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-500 rounded-full transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-xs text-muted-foreground">Tiến độ: {progressPct}%</span>
            <span className="text-xs text-muted-foreground">
              {completedLessons}/{totalLessons} bài học
            </span>
          </div>
        </div>

        {/* Chapter accordion list */}
        <div className="flex-1 overflow-y-auto">
          {chapters.map((chapter, chIdx) => {
            const isExpanded = expandedChapters.includes(chapter.id);
            const allLocked = chapter.lessons.every((l) => l.locked);

            return (
              <div key={chapter.id} className="border-b border-border last:border-0">
                {/* Chapter header */}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onToggleChapter(chapter.id)}
                  aria-expanded={isExpanded}
                  className="h-auto w-full justify-between whitespace-normal rounded-none px-5 py-4 text-left hover:bg-muted/50"
                >
                  <span className="text-sm font-semibold text-foreground">
                    Chương {chIdx + 1}: {chapter.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {allLocked && <Lock className="w-4 h-4 text-muted-foreground" />}
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                </Button>

                {/* Lessons */}
                {isExpanded && (
                  <div className="pb-2">
                    {chapter.lessons.map((lesson, lIdx) => {
                      const isCurrent = lesson.id === currentLessonId;

                      const content = (
                        <div
                          className={cn(
                            "flex items-center gap-3 px-5 py-3 transition-colors",
                            isCurrent && "bg-primary-50 border-l-3 border-primary-500 dark:bg-primary-500/10",
                            lesson.locked && "opacity-50"
                          )}
                        >
                          <LessonStatusIcon lesson={lesson} index={lIdx} isCurrent={isCurrent} />
                          <div className="flex-1 min-w-0">
                            <p
                              className={cn(
                                "text-sm leading-tight",
                                isCurrent ? "font-semibold text-primary-700 dark:text-primary-300" : "text-foreground",
                                lesson.locked && "text-muted-foreground"
                              )}
                            >
                              {isCurrent && <span className="inline-block w-2 h-2 rounded-full bg-green-400 mr-1.5 align-middle" />}
                              Bài {chIdx + 1}.{lIdx + 1}: {lesson.title}
                            </p>
                            <div className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
                              <Clock className="w-3 h-3" />
                              <span>{lesson.duration}</span>
                            </div>
                          </div>
                          {lesson.locked && <Lock className="w-4 h-4 text-gray-300 shrink-0" />}
                        </div>
                      );

                      if (lesson.locked) {
                        return <div key={lesson.id} className="cursor-not-allowed">{content}</div>;
                      }

                      // Demo mode: use callback instead of navigation
                      if (onSelectLesson) {
                        return (
                          <div key={lesson.id}>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => onSelectLesson(lesson.id)}
                              className="h-auto w-full justify-start whitespace-normal rounded-none p-0 text-left font-normal [&>div]:w-full"
                            >
                              {content}
                            </Button>
                            {isCurrent && <LessonSubItems chapter={chapter} currentLessonId={currentLessonId} />}
                          </div>
                        );
                      }

                      return (
                        <div key={lesson.id}>
                          <Link href={`/learn/${courseSlug}/${lesson.id}`} className="block" onClick={onNavigate}>
                            {content}
                          </Link>
                          {/* Show sub-items (quiz/exercise) under current lesson */}
                          {isCurrent && <LessonSubItems chapter={chapter} currentLessonId={currentLessonId} />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </TabsContent>
    </Tabs>
  );
}

function SidebarTabTrigger({ value, children }: { value: SidebarTab; children: ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="-mb-px flex-1 rounded-none border-b-2 border-transparent bg-transparent py-3 text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=active]:border-primary-500 data-[state=active]:bg-transparent data-[state=active]:text-primary-600 data-[state=active]:shadow-none dark:data-[state=active]:text-primary-400"
    >
      {children}
    </TabsTrigger>
  );
}

/** Right sidebar — light theme with progress and chapter accordion */
export function PlayerLessonSidebar({
  chapters,
  currentLessonId,
  courseSlug,
  className,
  onSelectLesson,
  lessonContent,
  serverProgressPct,
}: PlayerLessonSidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>("progress");
  // Sidebar 380px cố định chiếm gần hết viewport <1024px (H-10) — trên mobile
  // ẩn mặc định, mở dạng ngăn kéo toàn màn hình (Sheet) qua nút nổi bên dưới.
  // Sheet lo Esc, bẫy focus và trả focus về nút mở (L-05).
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const currentChapterId = chapters.find((ch) =>
    ch.lessons.some((l) => l.id === currentLessonId)
  )?.id;

  const [expandedChapters, setExpandedChapters] = useState<string[]>(
    currentChapterId ? [currentChapterId] : []
  );

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) =>
      prev.includes(chapterId)
        ? prev.filter((id) => id !== chapterId)
        : [...prev, chapterId]
    );
  };

  // S-P0-4: KHÔNG tự tính `progressPct` từ completed/total ở đây nữa — dùng
  // thẳng số % server trả (xem docstring `serverProgressPct` ở trên).
  const progressPct = Math.round(serverProgressPct ?? 0);

  const panelProps: SidebarPanelProps = {
    chapters,
    currentLessonId,
    courseSlug,
    onSelectLesson,
    lessonContent,
    progressPct,
    activeTab,
    onTabChange: setActiveTab,
    expandedChapters,
    onToggleChapter: toggleChapter,
  };

  return (
    <>
      {/* Nút mở nội dung bài học trên mobile (H-10) — sidebar ẩn mặc định dưới lg */}
      <Sheet open={isMobileOpen} onOpenChange={setIsMobileOpen}>
        <SheetTrigger asChild>
          <Button
            type="button"
            // left-4 (không phải right) để không đè lên FloatingButtons (AI/Sandbox FAB) ở góc phải.
            className="lg:hidden fixed bottom-24 left-4 z-30 h-auto gap-2 rounded-full px-4 py-2.5 text-sm shadow-lg"
            aria-label="Mở nội dung bài học"
          >
            <List className="h-4 w-4" aria-hidden="true" />
            Bài học
          </Button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="flex w-full max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none lg:hidden"
        >
          <SheetTitle className="sr-only">Nội dung bài học</SheetTitle>
          <SheetDescription className="sr-only">Lộ trình học tập và mục lục của bài đang học.</SheetDescription>
          <SidebarPanel {...panelProps} onNavigate={() => setIsMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Desktop (≥lg): sidebar cố định 380px trong layout. */}
      <aside
        className={cn(
          "bg-card border-l border-border overflow-hidden flex-col",
          "hidden lg:static lg:flex lg:w-[380px] lg:shrink-0",
          className
        )}
      >
        <SidebarPanel {...panelProps} />
      </aside>
    </>
  );
}
