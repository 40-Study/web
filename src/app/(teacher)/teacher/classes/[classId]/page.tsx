"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, ClipboardCheck } from "lucide-react";
import { ClassManagePanel } from "@/components/classes/class-manage-panel";
import { ClassAssignmentsList } from "@/components/classes/class-assignments-list";
import { ClassLiveRecordings } from "@/components/meet/class-live-recordings";
import { useClassById } from "@/hooks/queries/use-class-manage";

/**
 * Quản lý một lớp của giảng viên: kích hoạt, gán/gỡ giảng viên, ghi danh/gỡ học viên, lịch học.
 * Nút quay lại về danh sách lớp (/teacher/classes); mở từ trang khoá học (`?from=course`) thì về khoá học đó.
 * `?tab=schedule` mở thẳng tab "Lịch học" (đường dẫn từ trang điểm danh khi lớp chưa có buổi học).
 */
export default function TeacherClassManagePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const classId = String(params.classId ?? "");
  const { data: cls } = useClassById(classId);

  const backToCourse = searchParams.get("from") === "course" && !!cls?.course_id;
  const backHref = backToCourse ? `/teacher/courses/${cls?.course_id}` : "/teacher/classes";
  const backLabel = backToCourse ? "Khoá học của lớp" : "Lớp học của tôi";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {backLabel}
        </Link>
        {/* Q6-T07: lớp không tồn tại / không xem được chỉ có thẻ "Không tìm thấy lớp", không kèm nút Điểm danh sống. */}
        {cls && (
          <Link
            href={`/teacher/classes/${classId}/attendance`}
            className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary-300 hover:text-primary-600"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Điểm danh
          </Link>
        )}
      </div>
      <ClassManagePanel classId={classId} showMessageButton initialTab={searchParams.get("tab") === "schedule" ? "schedule" : "members"} />
      {/* QA-B-08: bài tập gắn với lớp đã có trong DB nhưng trang lớp không có lối vào; mỗi bài dẫn tới trang bài nộp. */}
      {cls && (
        <ClassAssignmentsList
          classId={classId}
          hrefFor={(id) => `/teacher/assignments/${id}/submissions`}
          emptyTitle="Chưa có bài tập nào cho lớp này."
          emptyDescription={
            <>
              Giao bài trong{" "}
              <Link
                href={cls.course_id ? `/teacher/assignments?courseId=${cls.course_id}` : "/teacher/assignments"}
                className="font-medium text-primary-600 hover:underline"
              >
                Quản lý bài tập
              </Link>
              .
            </>
          }
        />
      )}
      {/* C3: xem lại bản ghi các buổi live đã kết thúc của lớp. */}
      {cls && <ClassLiveRecordings classId={classId} />}
    </div>
  );
}
