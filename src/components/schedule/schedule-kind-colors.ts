/**
 * Nguồn của một mục lịch (khớp `ScheduleEvent.kind`, vắng = livestream): nhãn + màu dùng chung cho chú thích ở cột trái
 * của lịch và viền thẻ của chế độ danh sách, để hai nơi không lệch màu.
 */
export const SCHEDULE_KINDS = [
  { key: "livestream", label: "Lớp học trực tuyến", color: "#2563eb" },
  { key: "class-schedule", label: "Thời khoá biểu", color: "#0d9488" },
  { key: "class-session", label: "Buổi học của lớp", color: "#7c3aed" },
  // Việc riêng của người dùng (lưu ở backend): chỉ hiện trong chú thích khi lịch có loại này.
  { key: "personal-note", label: "Ghi chú cá nhân", color: "#d97706" },
] as const;

/** Loại chỉ hiện trong chú thích khi lịch đang có mục thuộc loại đó. */
export const OPTIONAL_SCHEDULE_KINDS: readonly string[] = ["personal-note"];

export type ScheduleKind = (typeof SCHEDULE_KINDS)[number]["key"];

export const SCHEDULE_KIND_COLOR: Record<ScheduleKind, string> = Object.fromEntries(
  SCHEDULE_KINDS.map((k) => [k.key, k.color]),
) as Record<ScheduleKind, string>;
