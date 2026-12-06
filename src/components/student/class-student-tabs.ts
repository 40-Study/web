/** Tab của trang một lớp (học viên). Theo `?tab=` để tải lại / chia sẻ link vẫn mở đúng tab. */
export const CLASS_STUDENT_TABS = [
  { value: "overview", label: "Tổng quan" },
  { value: "schedule", label: "Lịch" },
  { value: "assignments", label: "Bài tập" },
  { value: "live", label: "Buổi live & bản ghi" },
  { value: "attendance", label: "Chuyên cần" },
] as const;

export type ClassStudentTab = (typeof CLASS_STUDENT_TABS)[number]["value"];

/** Giá trị `?tab=` đồng nghĩa với tab "Buổi live & bản ghi" vẫn mở đúng tab; giá trị `value` hiện hành luôn dùng được. */
const TAB_ALIASES: Record<string, ClassStudentTab> = {
  recordings: "live",
  recording: "live",
  livestream: "live",
};

/** Giá trị lạ hoặc vắng: "Tổng quan". */
export function parseClassStudentTab(value: string | null | undefined): ClassStudentTab {
  if (value && Object.prototype.hasOwnProperty.call(TAB_ALIASES, value)) return TAB_ALIASES[value];
  return CLASS_STUDENT_TABS.some((t) => t.value === value) ? (value as ClassStudentTab) : "overview";
}
