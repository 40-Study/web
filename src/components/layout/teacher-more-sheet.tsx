"use client";

import { MoreSheet, getOverflowItems, type MoreSheetProps } from "@/components/layout/more-sheet";
import { TEACHER_MENU_ITEMS, type TeacherMenuItem } from "@/components/layout/teacher-menu";

/**
 * Hộp "Khác" của giảng viên: lớp mỏng trên `MoreSheet` dùng chung (khu học viên dùng cùng component với menu của mình).
 * Giữ tên cũ để bottom-nav và test giảng viên không phải đổi.
 */
export function getTeacherOverflowItems(tabHrefs: readonly string[]): TeacherMenuItem[] {
  return getOverflowItems(TEACHER_MENU_ITEMS, tabHrefs);
}

export function TeacherMoreSheet(props: Omit<MoreSheetProps, "navLabel">) {
  return <MoreSheet {...props} navLabel="Trang giảng viên khác" />;
}
