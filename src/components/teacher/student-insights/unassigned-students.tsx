"use client";

import Link from "next/link";
import { MessageUserButton } from "@/components/chat/message-user-button";
import { useMyStudents } from "@/hooks/queries/use-classes";
import { groupStudents } from "@/app/(teacher)/teacher/students/group-students";
import type { TeacherStudent } from "@/services/teacher.service";

/**
 * Học viên ghi danh khoá của bạn nhưng KHÔNG ở lớp nào bạn phụ trách (mọi dòng đều không có class_id), gộp 1 dòng/học viên.
 * Ai có ít nhất một lớp đã hiện trong bảng chỉ số nên không lặp lại ở đây.
 */
export function unassignedStudents(rows: TeacherStudent[]) {
  const inClass = new Set(rows.filter((r) => r.class_id).map((r) => r.id));
  return groupStudents(rows.filter((r) => !inClass.has(r.id)));
}

/**
 * "Chưa xếp lớp": danh sách chỉ số theo lớp không có những học viên này, nên liệt kê riêng (nguồn GET /teachers/me/students)
 * với lối vào hồ sơ cơ bản và nhắn tin. Không có ai thì không vẽ gì.
 */
export function UnassignedStudents() {
  const { data } = useMyStudents();
  const students = data ? unassignedStudents(data) : [];
  if (students.length === 0) return null;
  return (
    <section aria-labelledby="unassigned-h" className="pt-4">
      <div className="flex items-baseline gap-2 border-b pb-2.5">
        <h2 id="unassigned-h" className="text-base font-semibold">
          Chưa xếp lớp
        </h2>
        <span className="text-muted-foreground">{students.length}</span>
        <span className="text-[13px] text-muted-foreground">
          · ghi danh khoá nhưng chưa vào lớp nên chưa có chỉ số và cảnh báo
        </span>
      </div>
      <ul aria-label="Học viên chưa xếp lớp">
        {students.map((s) => (
          <li key={s.id} className="flex items-center gap-3 border-b py-3">
            <div className="min-w-0 flex-1">
              <Link
                href={`/teacher/students/${s.id}`}
                className="font-medium text-foreground hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {s.name}
              </Link>
              <p className="text-[13px] text-muted-foreground">
                {s.studentId ? `Mã HS: ${s.studentId} · ` : ""}
                {s.courses.map((c) => c.courseName).join(", ")}
              </p>
            </div>
            <MessageUserButton userId={s.id} name={s.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}
