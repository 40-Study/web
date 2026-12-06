"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClassCreateForm } from "@/components/teacher/class-create-form";
import { classKeys } from "@/hooks/queries/use-classes";
import { isCohortCourse } from "@/lib/course-delivery-mode";
import type { Class } from "@/services/class.service";

interface TeacherClassCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Khoá của giảng viên; chỉ khoá học theo lớp (`delivery_mode = cohort`) mới mở lớp được. */
  courses: { id: string; title: string; delivery_mode?: string | null }[];
  /** /courses/mine chưa về: hiện đang tải, không vội nói "chưa có khoá". */
  loading?: boolean;
}

/**
 * "+ Tạo lớp": lớp luôn thuộc một khoá học theo lớp. Bước 1 chọn khoá, bước 2 hiện đúng form tạo lớp của trang khoá
 * (`ClassCreateForm`), tạo xong chuyển sang trang lớp mới. Chưa có khoá nào thì dẫn tới tạo khoá học.
 */
export function TeacherClassCreateDialog({ open, onOpenChange, courses: allCourses, loading = false }: TeacherClassCreateDialogProps) {
  // Khoá tự học không có lớp: chỉ cho chọn khoá học theo lớp.
  const courses = allCourses.filter((course) => isCohortCourse(course.delivery_mode));
  const onlySelfPaced = allCourses.length > 0 && courses.length === 0;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = courses.find((course) => course.id === pickedId) ?? null;

  // Đóng hộp thì lần mở sau quay về bước chọn khoá, không giữ form dở.
  useEffect(() => {
    if (!open) setPickedId(null);
  }, [open]);

  function handleCreated(created: Class) {
    queryClient.invalidateQueries({ queryKey: classKeys.all });
    onOpenChange(false);
    router.push(`/teacher/classes/${created.id}`);
  }

  if (picked) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tạo lớp mới</DialogTitle>
            <DialogDescription>Khoá học: {picked.title}</DialogDescription>
          </DialogHeader>
          <ClassCreateForm
            courseId={picked.id}
            deliveryMode={picked.delivery_mode}
            onCreated={handleCreated}
            onCancel={() => setPickedId(null)}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tạo lớp mới</DialogTitle>
          <DialogDescription>
            {loading
              ? "Đang tải khoá học của bạn…"
              : courses.length > 0
                ? "Chọn khoá học theo lớp để tạo lớp."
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
                <button
                  type="button"
                  onClick={() => setPickedId(course.id)}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground">{course.title}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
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
