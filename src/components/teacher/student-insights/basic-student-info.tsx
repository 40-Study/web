"use client";

import Link from "next/link";
import { Phone } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { MessageUserButton } from "@/components/chat/message-user-button";
import { useMyStudents } from "@/hooks/queries/use-classes";
import { groupStudents, type GroupedStudent } from "@/app/(teacher)/teacher/students/group-students";

export const ENROLLMENT_STATUS_LABEL: Record<GroupedStudent["status"], string> = {
  active: "Đang học",
  graduated: "Hoàn thành",
  inactive: "Không hoạt động",
};

/** Thông tin ghi danh (mã HS, phụ huynh + SĐT, khoá, trạng thái) từ GET /teachers/me/students — gồm cả học viên chưa xếp lớp. */
export function useBasicStudent(studentId: string) {
  const query = useMyStudents();
  const student = query.data ? groupStudents(query.data).find((s) => s.id === studentId) : undefined;
  return { ...query, student };
}

/** Số điện thoại phụ huynh: có số thì là liên kết tel:, không thì chữ thường. */
export function ParentPhone({ phone }: { phone?: string }) {
  if (!phone) return <span>chưa có SĐT</span>;
  return (
    <a href={`tel:${phone}`} className="inline-flex items-center gap-1 text-primary-600 hover:underline dark:text-primary-400">
      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
      {phone}
    </a>
  );
}

/**
 * Hồ sơ cơ bản khi học viên chỉ ghi danh khoá (chưa xếp lớp): chỉ số theo lớp chưa có, nhưng giảng viên vẫn xem được thông tin
 * liên hệ và nhắn tin thay vì gặp trang "Không tìm thấy".
 */
export function BasicStudentProfile({ student }: { student: GroupedStudent }) {
  return (
    <div className="space-y-4">
      <nav aria-label="Đường dẫn" className="text-[13px] text-muted-foreground">
        <Link href="/teacher/students?view=list" className="hover:underline">
          Học viên
        </Link>{" "}
        / <span aria-current="page">{student.name}</span>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Avatar fallback={student.name} size="lg" tone="soft" />
          <div>
            <h1 className="text-2xl font-bold">{student.name}</h1>
            <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
              <span>Mã HS: {student.studentId ?? "—"}</span>
              <span>{ENROLLMENT_STATUS_LABEL[student.status]}</span>
              <span>
                Phụ huynh: {student.parentName ?? "chưa liên kết"}
                {student.parentName && (
                  <>
                    {" · "}
                    <ParentPhone phone={student.parentPhone} />
                  </>
                )}
              </span>
            </p>
          </div>
        </div>
        <MessageUserButton userId={student.id} name={student.name} variant="button" />
      </div>
      <section aria-labelledby="basic-courses-h">
        <h2 id="basic-courses-h" className="border-b pb-2.5 text-base font-semibold">
          Khoá học
        </h2>
        <ul>
          {student.courses.map((c) => (
            <li key={`${c.courseId ?? c.courseName}-${c.className ?? ""}`} className="border-b py-3">
              <p className="font-medium">{c.courseName}</p>
              <p className="text-[13px] text-muted-foreground">{c.className ?? "Chưa xếp lớp"}</p>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-[13px] text-muted-foreground">
        Học viên chưa được xếp vào lớp nào bạn phụ trách nên chưa có chuyên cần, bài tập, điểm và cảnh báo. Xếp học viên vào
        lớp để theo dõi đầy đủ.
      </p>
    </div>
  );
}
