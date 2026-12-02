"use client";

import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { useEnrolledCourses } from "@/hooks/use-courses";
import { myClassKeys } from "@/hooks/queries/open-class-keys";
import { OPEN_CLASSES_STALE_MS } from "@/hooks/queries/use-class-selection";
import { myClassService, type MyClassResult } from "@/services/my-class.service";
import { buildStudentClassRefs, mayHaveClass } from "./class-student-model";

/**
 * Lớp của học viên: khoá đã ghi danh (trừ khoá tự học) rồi `GET /courses/:id/my-class` cho từng khoá. Cùng khoá cache
 * với "Khoá học của tôi" nên mở qua lại giữa hai trang không tải lại.
 *
 * Trạng thái: `isLoading` khi chưa biết đủ (khoá hoặc một lớp còn đang tải lần đầu); `failed` là các truy vấn lỗi
 * (khoá hoặc lớp của từng khoá), để trang hiện lỗi + "Thử lại" thay vì kết luận "chưa có lớp".
 */
export function useStudentClasses() {
  const enrolled = useEnrolledCourses();
  const courses = useMemo(() => (enrolled.data ?? []).filter(mayHaveClass), [enrolled.data]);
  const myClasses = useQueries({
    queries: courses.map((c) => ({
      queryKey: myClassKeys.course(String(c.id)),
      queryFn: () => myClassService.get(String(c.id)),
      // Cùng khoá cache với `useMyClass`/`useMyClassByCourse`: cùng staleTime để hai nơi không làm mới lệch nhau.
      staleTime: OPEN_CLASSES_STALE_MS,
    })),
  });

  const byCourse: Record<string, MyClassResult | undefined> = {};
  courses.forEach((c, i) => {
    byCourse[String(c.id)] = myClasses[i]?.data;
  });
  const classes = buildStudentClassRefs(courses, byCourse);

  const failed = [enrolled, ...myClasses].filter((q) => q.isError);
  return {
    classes,
    isLoading: enrolled.isLoading || myClasses.some((q) => q.isLoading),
    isError: failed.length > 0,
    /** Mọi truy vấn lỗi đều còn dữ liệu cache: hiện danh sách + thông báo; thiếu một khoá thì không được kết luận "chưa có lớp". */
    hasData: [enrolled, ...myClasses].every((q) => q.data !== undefined || !q.isError) && enrolled.data !== undefined,
    retry: () => Promise.all(failed.map((q) => q.refetch())),
  };
}
