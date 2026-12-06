"use client";

import { SafeImage } from "@/components/ui/safe-image";
import { BookOpen, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStartDirectChat } from "@/hooks/use-start-direct-chat";
import type { ChildCourse } from "@/services/parent-dashboard.service";
import { ChildSectionError } from "./child-section-error";
import { ChildPermissionDeniedNote, isChildPermissionDenied } from "./child-permission-denied-note";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

/**
 * Tab "Khoá học" của trang chi tiết con. E2 (QA vòng 2): mỗi khoá có nút "Nhắn giảng viên" —
 * tạo/mở hội thoại trực tiếp (`POST /conversations/direct`) rồi chuyển sang /messages với hội
 * thoại đó được chọn sẵn. Khoá chưa gắn giảng viên (không có instructor_id) thì không hiện nút. Từ QA hồi quy
 * 03/10 backend cho phép nhắn giảng viên đang dạy con (conversation_service.go, nhánh phụ huynh -> giảng viên).
 */
export function ChildCoursesTab({
  courses,
  isLoading,
  isError = false,
  error,
  onRetry,
  showStaleNotice = true,
}: {
  courses?: ChildCourse[];
  /** Lỗi của query: 403 "con tắt quyền xem tiến độ" hiện lời giải thích thay cho lỗi tải + "Thử lại". */
  error?: unknown;
  isLoading: boolean;
  /** Q8-PG-05: API lỗi không được đọc thành "Chưa đăng ký khoá học nào". */
  isError?: boolean;
  onRetry?: () => unknown;
  /** false khi trang cha đã dựng MỘT thông báo "dữ liệu cũ" cấp trang (Q10 #148 M3). */
  showStaleNotice?: boolean;
}) {
  // Backend cho phụ huynh nhắn giảng viên đang dạy lớp/khoá mà con (liên kết đã xác nhận) ghi danh. Khi vẫn bị
  // từ chối (vd. giảng viên đã thôi dạy con, hoặc quyền liên hệ giảng viên của liên kết bị tắt) nói đúng điều
  // kiện đó thay vì danh sách quan hệ chung của backend (QA hồi quy A-06).
  const startChat = useStartDirectChat({
    forbiddenMessage:
      "Chưa nhắn được giảng viên này. Bạn chỉ nhắn được giảng viên đang dạy lớp hoặc khoá mà con bạn đang học, khi liên kết với con đã được xác nhận và còn quyền liên hệ giảng viên.",
  });

  if (isLoading) {
    return (
      <SectionSkeleton kind="cards" count={3} label="Đang tải" />
    );
  }
  if (isChildPermissionDenied(error)) return <ChildPermissionDeniedNote permission="progress" />;
  if (isError && !courses && onRetry) return <ChildSectionError label="danh sách khoá học" onRetry={onRetry} />;
  // Q10 #148 H1: refetch nền lỗi mà còn danh sách cache thì giữ danh sách + báo "Thử lại" (không nuốt lỗi âm thầm).
  const staleNotice =
    showStaleNotice && isError && courses && onRetry ? <StaleDataNotice resourceLabel="danh sách khoá học" onRetry={onRetry} /> : null;
  if (!courses || courses.length === 0) {
    return (
      <>
        {staleNotice}
        <p className="text-center text-muted-foreground py-8">Chưa đăng ký khoá học nào</p>
      </>
    );
  }

  const messageTeacher = startChat.start;

  return (
    <div className="space-y-3">
      {staleNotice}
      {courses.map((course) => (
        <div key={course.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 p-3 rounded-lg border hover:bg-muted/50">
          {course.course_thumbnail ? (
            <SafeImage src={course.course_thumbnail} alt={course.course_name} width={80} height={45} className="rounded object-cover" />
          ) : (
            <div className="w-20 h-11 rounded bg-muted-foreground/20 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-muted-foreground" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h2 className="font-medium text-foreground truncate">{course.course_name}</h2>
            <p className="text-sm text-muted-foreground truncate">{course.instructor_name || "Chưa có giảng viên"}</p>
          </div>
          <div className="text-right">
            <div className="text-sm font-medium text-primary-600 dark:text-primary-400">{Math.round(course.progress_percent)}%</div>
            <div className="w-20 h-2 bg-muted-foreground/20 rounded-full mt-1">
              <div className="h-full bg-primary-500 rounded-full" style={{ width: `${Math.min(100, course.progress_percent)}%` }} />
            </div>
          </div>
          {course.instructor_id && (
            <Button
              size="sm"
              variant="outline"
              className="w-full sm:w-auto"
              disabled={startChat.isPending}
              onClick={() => messageTeacher(course.instructor_id!)}
            >
              <MessageCircle className="w-4 h-4 mr-1.5" />
              Nhắn giảng viên
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
