"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SubtitleUploadField } from "@/components/teacher/subtitle-upload-field";
import { ArticleContentForm, type ArticleFormValue } from "@/components/teacher/article-content-form";
import { useSections } from "@/hooks/queries/use-sections";
import { useCourse } from "@/hooks/queries/use-courses";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { useLessons, useUpdateLesson } from "@/hooks/queries/use-lessons";
import {
  useCreateLessonContent,
  useLessonContents,
  useUpdateLessonContent,
} from "@/hooks/queries/use-lesson-content";
import { LessonAttachmentsManager } from "./lesson-attachments-manager";
import type { Section } from "@/types/section";
import type { Lesson } from "@/types/lesson";
import { PageHeaderSkeleton, SectionSkeleton } from "@/components/ui/page-skeletons";
import { ResourceLoadError } from "@/components/common/resource-unavailable";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Find lesson across all sections, returns { section, lesson } or null */
function findLessonInSections(
  sections: Section[],
  lessons: Map<string, Lesson[]>,
  lessonId: string
): { section: Section; lesson: Lesson } | null {
  for (const section of sections) {
    const sectionLessons = lessons.get(section.id) ?? [];
    const lesson = sectionLessons.find((l) => l.id === lessonId);
    if (lesson) return { section, lesson };
  }
  return null;
}

// Loại nội dung nằm trên LessonContent (Lesson.type đã bỏ) — QA 261008 T9.
const CONTENT_TYPE_LABEL: Record<string, string> = {
  video: "VIDEO",
  livestream: "LIVESTREAM",
  exercise: "BÀI TẬP",
  article: "BÀI VIẾT",
  quiz: "TRẮC NGHIỆM",
};

/** Nhãn loại theo nội dung thật của bài, không trùng lặp, giữ thứ tự xuất hiện. */
function contentTypeLabels(contents: { type: string }[]): string[] {
  return Array.from(new Set(contents.map((c) => c.type))).map(
    (type) => CONTENT_TYPE_LABEL[type] ?? type.toUpperCase()
  );
}

// ─── Inner component — rendered after sections load ───────────────────────────

function LessonDetailContent({
  courseId,
  lessonId,
  sections,
  readOnly,
}: {
  courseId: string;
  lessonId: string;
  sections: Section[];
  /** Q4-T13: khoá đang chờ duyệt bị backend khoá sửa (409 COURSE_PENDING_REVIEW), trang chỉ còn xem. */
  readOnly: boolean;
}) {
  // Load lessons for each section in parallel via individual hooks.
  // This is safe because hooks run in a stable order (sections order is stable).
  const s0 = useLessons(courseId, sections[0]?.id ?? "");
  const s1 = useLessons(courseId, sections[1]?.id ?? "");
  const s2 = useLessons(courseId, sections[2]?.id ?? "");
  const s3 = useLessons(courseId, sections[3]?.id ?? "");
  const s4 = useLessons(courseId, sections[4]?.id ?? "");
  const s5 = useLessons(courseId, sections[5]?.id ?? "");
  const s6 = useLessons(courseId, sections[6]?.id ?? "");
  const s7 = useLessons(courseId, sections[7]?.id ?? "");
  const s8 = useLessons(courseId, sections[8]?.id ?? "");
  const s9 = useLessons(courseId, sections[9]?.id ?? "");

  const allResults = [s0, s1, s2, s3, s4, s5, s6, s7, s8, s9];
  const isLoading = allResults.slice(0, sections.length).some((r) => r.isLoading);

  const lessonsMap = useMemo(() => {
    const map = new Map<string, Lesson[]>();
    sections.forEach((section, idx) => {
      const result = allResults[idx];
      if (result?.data) map.set(section.id, result.data);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sections, s0.data, s1.data, s2.data, s3.data, s4.data, s5.data, s6.data, s7.data, s8.data, s9.data]);

  // Section THẬT của bài này — review vòng 1 (#14): trước đây `useUpdateLesson`
  // luôn nhận `sections[0]`, nên sửa bài ở chương khác invalidate sai key
  // (`lessonKeys.bySection`), danh sách bài của chương thật không refresh.
  const found = isLoading ? null : findLessonInSections(sections, lessonsMap, lessonId);
  const updateLesson = useUpdateLesson(courseId, found?.section.id ?? sections[0]?.id ?? "");
  const { data: contents = [], isLoading: contentsLoading } = useLessonContents(lessonId);
  const createContent = useCreateLessonContent(lessonId);
  const updateContent = useUpdateLessonContent(lessonId);
  const [addingArticle, setAddingArticle] = useState(false);
  const article = contents.find((c) => c.type === "article");

  // Lỗi đã được hook toast chung; ném lại để `ArticleContentForm` hiện lý do cụ thể ngay dưới form
  // và GIỮ nguyên nội dung giáo viên đã viết.
  const saveArticle = async (value: ArticleFormValue) => {
    if (article) {
      await updateContent.mutateAsync({
        contentId: article.id,
        data: { title: value.title, article_body: value.articleBody },
      });
      return;
    }
    await createContent.mutateAsync({
      type: "article",
      title: value.title,
      article_body: value.articleBody,
      is_mandatory: true,
    });
    setAddingArticle(false);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeaderSkeleton withAction={false} />
        <SectionSkeleton kind="detail" label="Đang tải bài học" />
      </div>
    );
  }

  if (!found) {
    notFound();
    return null;
  }

  const { section, lesson } = found;
  // Vị trí 1-based trong chương: display_order của API có thể bắt đầu từ 0 hoặc có khoảng trống.
  const siblings = [...(lessonsMap.get(section.id) ?? [])].sort((a, b) => a.display_order - b.display_order);
  const position = Math.max(siblings.findIndex((l) => l.id === lesson.id), 0) + 1;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/teacher/courses/${courseId}`} aria-label="Quay lại khoá học">
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-semibold">{lesson.title}</h1>
            <p className="text-sm text-muted-foreground">{section.title}</p>
          </div>
        </div>
        <Button asChild>
          <Link href={`/teacher/assignments?courseId=${courseId}&lessonId=${lesson.id}`}>
            Giao bài tập
          </Link>
        </Button>
      </div>

      {readOnly && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Khoá học đang chờ duyệt nên bài học chỉ xem được. Muốn chỉnh sửa, hãy rút yêu cầu duyệt ở trang khoá học.
        </p>
      )}

      {/* Lesson info card */}
      <Card>
        <CardContent className="space-y-3 p-6">
          <div className="flex items-center gap-2">
            {contentTypeLabels(contents).map((label) => (
              <Badge key={label}>{label}</Badge>
            ))}
            {/* API không có trạng thái nháp/xuất bản cho bài học; chỉ có cờ xem trước miễn phí. */}
            {lesson.is_preview && <Badge variant="success">Xem trước miễn phí</Badge>}
            {lesson.duration && (
              <Badge variant="outline">{Math.floor(lesson.duration / 60)}:{String(lesson.duration % 60).padStart(2, "0")}</Badge>
            )}
          </div>
          {lesson.description && (
            <div>
              <p className="text-sm font-medium">Mô tả</p>
              <p className="whitespace-pre-line text-sm text-muted-foreground">{lesson.description}</p>
            </div>
          )}
          <div className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Vị trí:</span> {position}
          </div>
        </CardContent>
      </Card>

      {/* Nội dung bài viết (QA 261008 T1): soạn/sửa article của bài ngay tại đây */}
      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="text-base font-semibold text-foreground">Nội dung bài viết</h2>
          {contentsLoading ? (
            <SectionSkeleton kind="list" count={2} label="Đang tải nội dung" />
          ) : readOnly ? (
            article ? (
              <div className="space-y-2">
                <p className="font-medium">{article.title}</p>
                <div
                  className="prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.article_body ?? "") }}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Bài học này chưa có bài viết.</p>
            )
          ) : article ? (
            <ArticleContentForm
              // Nạp lại form khi bản lưu đổi (vd sau khi lưu, hoặc nội dung đổi từ nơi khác).
              key={`${article.id}:${article.updated_at ?? ""}`}
              initialTitle={article.title}
              initialBody={article.article_body ?? ""}
              submitLabel="Lưu thay đổi"
              onSubmit={saveArticle}
            />
          ) : contents.length === 0 || addingArticle ? (
            <ArticleContentForm
              initialTitle={lesson.title}
              submitLabel="Tạo bài viết"
              onSubmit={saveArticle}
              onCancel={contents.length > 0 ? () => setAddingArticle(false) : undefined}
            />
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Bài học này chưa có bài viết.</p>
              <Button variant="outline" onClick={() => setAddingArticle(true)}>
                Thêm bài viết
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Phụ đề bài giảng (contract §4) — upload ngay cạnh thông tin video */}
      {lesson.type === "video" && !readOnly && (
        <Card>
          <CardContent className="p-6">
            <SubtitleUploadField
              courseId={courseId}
              lessonId={lesson.id}
              currentUrl={lesson.subtitle_url}
              onUploaded={(subtitleUrl) =>
                updateLesson.mutate({ id: lesson.id, data: { subtitle_url: subtitleUrl } })
              }
              onCleared={() =>
                updateLesson.mutate({ id: lesson.id, data: { subtitle_url: null } })
              }
            />
          </CardContent>
        </Card>
      )}

      {/* Tài liệu đính kèm (G29, §4.4b): GV tải lên / xoá; học viên thấy ở tab "Tài liệu học tập". */}
      <Card>
        <CardContent className="p-6">
          <LessonAttachmentsManager lessonId={lesson.id} readOnly={readOnly} />
        </CardContent>
      </Card>

      {/* Comments — no backend endpoint yet, show empty state */}
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            <h2 className="text-base font-semibold text-foreground">Bình luận học viên</h2>
          </div>
          <p className="text-sm text-muted-foreground">Chưa có bình luận nào cho bài học này.</p>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Page entry point ─────────────────────────────────────────────────────────

export default function TeacherLessonDetailPage() {
  const params = useParams<{ id: string; lessonId: string }>();
  const courseId = params.id;
  const lessonId = params.lessonId;

  const { data: sections, isLoading: sectionsLoading, isError: sectionsError, refetch: refetchSections } = useSections(courseId);
  const { data: course, isLoading: courseLoading } = useCourse(courseId);

  // Lỗi tải chương: báo lỗi + Thử lại, không để khung chờ quay mãi.
  if (sectionsError && !sections) {
    return <ResourceLoadError resourceLabel="khoá học" onRetry={() => void refetchSections()} />;
  }
  // Chờ cả khoá học: trạng thái "chờ duyệt" quyết định trang chỉ xem hay sửa được, không nháy giao diện sửa rồi khoá.
  if (sectionsLoading || courseLoading || !sections) {
    return (
      <div className="space-y-6">
        <PageHeaderSkeleton withAction={false} />
        <SectionSkeleton kind="detail" label="Đang tải bài học" />
      </div>
    );
  }

  return (
    <LessonDetailContent
      courseId={courseId}
      lessonId={lessonId}
      sections={sections}
      readOnly={course?.status === "pending_review"}
    />
  );
}
