"use client";

import { useState } from "react";
import { useMyClass, useOpenClasses } from "@/hooks/queries/use-class-selection";
import { normalizeRole } from "@/lib/routes";
import { enrolledClassLabel, pickableClasses } from "@/lib/class-selection";
import { DEFAULT_DELIVERY_MODE, type DeliveryMode } from "@/lib/course-delivery-mode";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Trạng thái chọn lớp của trang khoá học (một nguồn cho mục "Lớp học & lịch học" và nút mua ở sidebar).
 *
 * - `readOnly`: đã ghi danh, hoặc phụ huynh (không mua cho chính mình): chỉ xem lớp, không chọn, không bắt chọn.
 * - `pending`: người mua còn đang tải danh sách lớp lần đầu. Chưa biết khoá có lớp hay không nên CHẶN mua ("Đang tải danh sách lớp…"),
 *   nếu không bấm "Đăng ký miễn phí" kịp lúc sẽ ghi danh không lớp.
 * - `loadFailed`: tải danh sách lớp lỗi (5xx / mất mạng) và chưa có dữ liệu. CỐ Ý không chặn mua: backend vẫn nhận đơn không lớp
 *   và giáo viên xếp lớp sau, nên một lỗi tải không được làm mất doanh thu. UI báo rõ điều này kèm "Thử lại".
 * - `required`: chưa ghi danh và có >= 1 lớp còn chỗ. Backend không có endpoint (404 -> `classes === null`) thì không bắt.
 * - `classId`: lớp đang chọn, ĐƯỢC SUY RA từ danh sách mới nhất. Lớp vừa hết chỗ/đóng thì tự rơi về `null`, không giữ id cũ.
 * - `enrolledLabel`: "Lớp của bạn" / "Chờ xếp lớp" khi đã ghi danh (từ GET /courses/:id/my-class, quay về `is_member` nếu backend cũ).
 * - `intakeOnly`: khoá học theo lớp (`cohort`), người mua, danh sách lớp đã tải và KHÔNG có lớp nào còn chỗ: không bán được,
 *   trang thay nút mua bằng "đăng ký nhận thông báo khai giảng" (contract course-delivery-mode). Chưa biết (đang tải / lỗi / 404) thì
 *   `false`: không chặn mua theo phỏng đoán, backend vẫn trả 409 COURSE_NO_OPEN_CLASS nếu thật sự chưa có lớp.
 */
export function useCourseClassPick(courseId: string, isEnrolled: boolean, deliveryMode: DeliveryMode = DEFAULT_DELIVERY_MODE) {
  // Khoá tự học KHÔNG có lớp (chỉ khoá học theo lớp mới có): không hỏi lớp, và dù API có trả lớp cũng coi như không có
  // (`classes = null` = "không áp dụng"): không hiện mục lớp, không bắt chọn, mua/ghi danh thẳng.
  const isCohort = deliveryMode === "cohort";
  const query = useOpenClasses(isCohort ? courseId : "");
  const myClass = useMyClass(courseId, isEnrolled && isCohort);
  const isParent = useAuthStore((s) => normalizeRole(s.activeRole) === "PARENT");
  const [selectedId, select] = useState<string | null>(null);

  const classes = isCohort ? query.data : null;
  const readOnly = isEnrolled || isParent;
  const openList = Array.isArray(classes) ? classes : null;
  const picked = !readOnly && openList ? openList.find((c) => c.id === selectedId && !c.is_full) : undefined;
  const enrolledLabel = isEnrolled && isCohort ? enrolledClassLabel(myClass.data, classes) : null;

  return {
    deliveryMode,
    intakeOnly: isCohort && !readOnly && openList !== null && pickableClasses(openList).length === 0,
    query,
    classes,
    isEnrolled,
    readOnly,
    pending: isCohort && !readOnly && query.isLoading,
    loadFailed: isCohort && !readOnly && query.isError && classes === undefined,
    required: !readOnly && openList !== null && pickableClasses(openList).length > 0,
    classId: picked?.id ?? null,
    className: picked?.name,
    enrolledLabel,
    select,
    /**
     * Hiện mục lớp: còn tải/lỗi thì hiện (skeleton/Thử lại); có lớp thì hiện; chưa có lớp thì CHỈ khoá học theo lớp hiện ghi chú
     * "chưa mở lớp" cho người mua (khoá tự học không có lớp là chuyện bình thường, ẩn hẳn mục), trừ học viên đang ở một lớp
     * không còn mở (đã kết thúc) vẫn thấy lớp của mình.
     */
    visible:
      classes !== null &&
      (classes === undefined || classes.length > 0 || (isCohort && !readOnly) || enrolledLabel?.kind === "member"),
  };
}

export type CourseClassPick = ReturnType<typeof useCourseClassPick>;
