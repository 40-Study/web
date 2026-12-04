"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useEnrolledCourses } from "@/hooks/use-courses";
import { myClassKeys } from "@/hooks/queries/open-class-keys";
import { OPEN_CLASSES_STALE_MS } from "@/hooks/queries/use-class-selection";
import { myClassService } from "@/services/my-class.service";
import { buildStudentClassRefs } from "./class-student-model";

/**
 * Lớp của học viên: `GET /me/classes` liệt kê mọi lớp đang học (kể cả lớp không gắn khoá và nhiều lớp cùng khoá). Khoá đã ghi danh
 * chỉ để bổ sung tên khoá/giảng viên cho thẻ lớp, nên không chặn danh sách khi nó chưa tải hoặc lỗi.
 *
 * Trạng thái: `isLoading` khi danh sách lớp chưa tải lần đầu; `isError`/`hasData` để trang hiện lỗi + "Thử lại" thay vì kết luận
 * "chưa có lớp".
 */
export function useStudentClasses() {
  const enrolled = useEnrolledCourses();
  const list = useQuery({
    queryKey: myClassKeys.mine,
    queryFn: () => myClassService.list(),
    staleTime: OPEN_CLASSES_STALE_MS,
  });
  const classes = useMemo(() => buildStudentClassRefs(list.data ?? [], enrolled.data ?? []), [list.data, enrolled.data]);

  return {
    classes,
    isLoading: list.isLoading,
    isError: list.isError,
    /** Có danh sách lớp (kể cả từ cache khi lần làm mới lỗi): hiện danh sách + thông báo thay vì trang lỗi trống. */
    hasData: list.data !== undefined,
    retry: () => list.refetch(),
  };
}
