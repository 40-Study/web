"use client";

import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isCohortCourse } from "@/lib/course-delivery-mode";

interface TeacherClassCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Khoá của giảng viên; chỉ khoá học theo lớp (`delivery_mode = cohort`) mới mở lớp được. */
  courses: { id: string; title: string; delivery_mode?: string | null }[];
  /** /courses/mine chưa về: hiện đang tải, không vội nói "chưa có khoá". */
  loading?: boolean;
}

/**
 * "+ Tạo lớp": lớp luôn thuộc một khoá, form tạo lớp nằm ở trang khoá (nút "Quản lý lớp"), nên hộp này chỉ cho chọn
 * khoá rồi chuyển sang trang đó. Chưa có khoá nào thì dẫn tới tạo khoá học.
 */
export function TeacherClassCreateDialog({ open, onOpenChange, courses: allCourses, loading = false }: TeacherClassCreateDialogProps) {
  // Khoá tự học không có lớp: chỉ cho chọn khoá học theo lớp.
  const courses = allCourses.filter((course) => isCohortCourse(course.delivery_mode));
  const onlySelfPaced = allCourses.length > 0 && courses.length === 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tạo lớp mới</DialogTitle>
          <DialogDescription>
            {loading
              ? "Đang tải khoá học của bạn…"
              : courses.length > 0
                ? "Chọn khoá học theo lớp của lớp. Ở trang khoá, bấm \"Quản lý lớp\" để tạo lớp."
                : onlySelfPaced
                  ? "Lớp chỉ mở cho khoá \"Học theo lớp\". Các khoá của bạn đều là khoá tự học: vào sửa một khoá và đổi Hình thức học sang \"Học theo lớp\"."
                  : "Lớp học thuộc một khoá học. Bạn cần tạo khoá học trước."}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : courses.length > 0 ? (
          <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
            {courses.map((course) => (
              <li key={course.id}>
                <Link
                  href={`/teacher/courses/${course.id}`}
                  onClick={() => onOpenChange(false)}
                  className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground">{course.title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : onlySelfPaced ? (
          <Link href="/teacher/courses" onClick={() => onOpenChange(false)} className={buttonVariants({ className: "w-full" })}>
            Đến danh sách khoá học
          </Link>
        ) : (
          <Link href="/teacher/courses/create" onClick={() => onOpenChange(false)} className={buttonVariants({ className: "w-full" })}>
            Tạo khoá học
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}
