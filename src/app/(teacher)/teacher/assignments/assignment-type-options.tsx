import { Code2, FileText, Layers3, Terminal } from "lucide-react";
import type { AssignmentType, DifficultyLevel } from "@/services/assignment.service";

/**
 * Backend Assignment.Type chỉ nhận 3 giá trị (check:type IN ('live_coding',
 * 'homework','project') — internal/model/assignment.go). Ô chọn "Loại bài tập" của form giao bài có thêm lựa chọn
 * `coding_homework`: bài lập trình giao theo lớp / buổi (có ngôn ngữ + bộ test) lưu với type `homework`; còn "Bài tập về nhà"
 * và "Dự án" là bài không chấm code.
 */
export type AssignmentFormType = AssignmentType | "coding_homework";

export const ASSIGNMENT_TYPE_OPTIONS: { value: AssignmentFormType; label: string; icon: React.ReactNode }[] = [
  { value: "live_coding", label: "Lập trình trực tiếp", icon: <Code2 className="h-4 w-4" /> },
  { value: "coding_homework", label: "Bài tập lập trình", icon: <Terminal className="h-4 w-4" /> },
  { value: "homework", label: "Bài tập về nhà", icon: <FileText className="h-4 w-4" /> },
  { value: "project", label: "Dự án", icon: <Layers3 className="h-4 w-4" /> },
];

/** Loại bài của form → type gửi backend. */
export function backendTypeOf(value: AssignmentFormType): AssignmentType {
  return value === "coding_homework" ? "homework" : value;
}

/** Bài có máy chấm (ngôn ngữ, bộ test): lập trình trực tiếp và bài tập lập trình. */
export function isCodeFormType(value: AssignmentFormType): boolean {
  return value === "live_coding" || value === "coding_homework";
}

/** Bài không gắn buổi học (giao cho cả lớp) không thể là bài lập trình trực tiếp (cần buổi live). */
export const CLASS_WIDE_TYPE_OPTIONS = ASSIGNMENT_TYPE_OPTIONS.filter((o) => o.value !== "live_coding");

/** QA vòng 2 (D8): badge từng in thẳng enum `LIVE_CODING`; nay dùng nhãn tiếng Việt cùng nguồn với ô chọn. */
export const TYPE_LABEL = Object.fromEntries(
  ASSIGNMENT_TYPE_OPTIONS.filter((o) => o.value !== "coding_homework").map((o) => [o.value, o.label])
) as Record<AssignmentType, string>;

/** Nhãn của ô chọn (kể cả "Bài tập lập trình"). */
export const FORM_TYPE_LABEL = Object.fromEntries(ASSIGNMENT_TYPE_OPTIONS.map((o) => [o.value, o.label])) as Record<
  AssignmentFormType,
  string
>;

export const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: "easy", label: "Dễ" },
  { value: "medium", label: "Trung bình" },
  { value: "hard", label: "Khó" },
];
