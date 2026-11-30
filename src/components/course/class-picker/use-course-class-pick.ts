"use client";

import { useState } from "react";
import { useOpenClasses } from "@/hooks/queries/use-class-selection";
import { normalizeRole } from "@/lib/routes";
import { pickableClasses } from "@/lib/class-selection";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Trạng thái chọn lớp của trang khoá học (một nguồn cho mục "Lớp học & lịch học" và nút mua ở sidebar).
 *
 * - `readOnly`: đã ghi danh, hoặc phụ huynh (không mua cho chính mình): chỉ xem lớp, không chọn, không bắt chọn.
 * - `required`: chưa ghi danh và có >= 1 lớp còn chỗ. Backend không có endpoint (404 -> `classes === null`) thì không bắt.
 * - `classId`: lớp đang chọn, ĐƯỢC SUY RA từ danh sách mới nhất. Lớp vừa hết chỗ/đóng thì tự rơi về `null`, không giữ id cũ.
 */
export function useCourseClassPick(courseId: string, isEnrolled: boolean) {
  const query = useOpenClasses(courseId);
  const isParent = useAuthStore((s) => normalizeRole(s.activeRole) === "PARENT");
  const [selectedId, select] = useState<string | null>(null);

  const classes = query.data;
  const readOnly = isEnrolled || isParent;
  const openList = Array.isArray(classes) ? classes : null;
  const picked = !readOnly && openList ? openList.find((c) => c.id === selectedId && !c.is_full) : undefined;

  return {
    query,
    classes,
    isEnrolled,
    readOnly,
    required: !readOnly && openList !== null && pickableClasses(openList).length > 0,
    classId: picked?.id ?? null,
    className: picked?.name,
    select,
    /** Hiện mục lớp: còn tải/lỗi thì hiện (skeleton/Thử lại); có lớp thì hiện; chưa có lớp thì chỉ hiện ghi chú cho người mua. */
    visible: classes !== null && (classes === undefined || classes.length > 0 || !readOnly),
  };
}

export type CourseClassPick = ReturnType<typeof useCourseClassPick>;
