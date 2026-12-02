/** Tab của trang một lớp (học viên). Theo `?tab=` để tải lại / chia sẻ link vẫn mở đúng tab. */
export const CLASS_STUDENT_TABS = [
  { value: "overview", label: "Tổng quan" },
  { value: "schedule", label: "Lịch" },
  { value: "assignments", label: "Bài tập" },
  { value: "live", label: "Live & bản ghi" },
  { value: "attendance", label: "Chuyên cần" },
] as const;

export type ClassStudentTab = (typeof CLASS_STUDENT_TABS)[number]["value"];

/** Giá trị lạ hoặc vắng: "Tổng quan". */
export function parseClassStudentTab(value: string | null | undefined): ClassStudentTab {
  return CLASS_STUDENT_TABS.some((t) => t.value === value) ? (value as ClassStudentTab) : "overview";
}
