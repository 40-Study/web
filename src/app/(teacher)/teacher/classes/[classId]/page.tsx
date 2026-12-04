"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ClassManagePanel, parseClassPanelTab, type ClassPanelTab } from "@/components/classes/class-manage-panel";
import { ClassAssignmentsList } from "@/components/classes/class-assignments-list";
import { ClassLiveRecordings } from "@/components/meet/class-live-recordings";
import { useClassById } from "@/hooks/queries/use-class-manage";
import { StartClassNowButton } from "@/components/teacher/start-class-now-button";
import { isClassArchived } from "@/lib/class-status";
import { isSubstituteOnlyClass } from "@/lib/class-teacher-role";

/**
 * Quản lý một lớp của giảng viên: kích hoạt, gán/gỡ giảng viên, ghi danh/gỡ học viên, lịch học, bài tập, bản ghi.
 * Nút quay lại về danh sách lớp (/teacher/classes); mở từ trang khoá học (`?from=course`) thì về khoá học đó.
 * Tab theo `?tab=overview|students|schedule|assignments|recordings|teachers` (mặc định `overview`); `?tab=schedule` là
 * đường dẫn từ trang điểm danh khi lớp chưa có buổi học, `?tab=members` là giá trị cũ nay mở tab Học viên.
 */
export default function TeacherClassManagePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const classId = String(params.classId ?? "");
  const { data: cls } = useClassById(classId);

  const backToCourse = searchParams.get("from") === "course" && !!cls?.course_id;
  const backHref = backToCourse ? `/teacher/courses/${cls?.course_id}` : "/teacher/classes";
  const backLabel = backToCourse ? "Khoá học của lớp" : "Lớp học của tôi";
  const tab = parseClassPanelTab(searchParams.get("tab"));

  // Đổi tab ghi vào URL (giữ các tham số khác như ?from=course) để tải lại / chia sẻ link vẫn mở đúng tab.
  const selectTab = (next: ClassPanelTab) => {
    const query = new URLSearchParams(searchParams.toString());
    query.set("tab", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="inline-flex min-h-[44px] items-center gap-1 text-sm text-muted-foreground hover:text-foreground sm:min-h-0"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
        </Link>
        {/* Lớp lưu trữ chỉ đọc và người chỉ dạy thay không mở được phòng: backend từ chối nên không mời bấm. */}
        {cls && !isClassArchived(cls.status) && !isSubstituteOnlyClass(cls) && (
          <StartClassNowButton classId={classId} classLabel={cls.name} className="min-h-[44px] sm:min-h-0" />
        )}
      </div>
      <ClassManagePanel
        classId={classId}
        tab={tab}
        onTabChange={selectTab}
        showMessageButton
        attendanceHref={`/teacher/classes/${classId}/attendance`}
        absenceRequestsHref="/teacher/absence-requests"
        courseHrefFor={(courseId) => `/teacher/courses/${courseId}`}
        // QA-B-08: bài tập gắn với lớp đã có trong DB nhưng trang lớp không có lối vào; mỗi bài dẫn tới trang bài nộp.
        assignmentsTab={
          <ClassAssignmentsList
            classId={classId}
            hrefFor={(id) => `/teacher/assignments/${id}/submissions`}
            emptyTitle="Chưa có bài tập nào cho lớp này."
            emptyDescription={
              <>
                Giao bài trong{" "}
                <Link
                  href={cls?.course_id ? `/teacher/assignments?courseId=${cls.course_id}&classId=${classId}` : "/teacher/assignments"}
                  className="font-medium text-primary-600 hover:underline"
                >
                  Quản lý bài tập
                </Link>
                .
              </>
            }
          />
        }
        // C3: xem lại bản ghi các buổi live đã kết thúc của lớp.
        recordingsTab={<ClassLiveRecordings classId={classId} />}
      />
    </div>
  );
}
