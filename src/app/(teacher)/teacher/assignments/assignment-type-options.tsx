import { Code2, FileText, Layers3 } from "lucide-react";
import type { AssignmentType, DifficultyLevel } from "@/services/assignment.service";

/**
 * Backend Assignment.Type chỉ nhận 3 giá trị (check:type IN ('live_coding',
 * 'homework','project') — internal/model/assignment.go). Không có "quiz"/
 * "document" như bản mock cũ; map gần nhất: quiz/code → live_coding.
 */
export const ASSIGNMENT_TYPE_OPTIONS: { value: AssignmentType; label: string; icon: React.ReactNode }[] = [
  { value: "live_coding", label: "Lập trình trực tiếp", icon: <Code2 className="h-4 w-4" /> },
  { value: "homework", label: "Bài tập về nhà", icon: <FileText className="h-4 w-4" /> },
  { value: "project", label: "Dự án", icon: <Layers3 className="h-4 w-4" /> },
];

/** Bài không gắn buổi học (giao cho cả lớp) chỉ có thể là bài về nhà hoặc dự án; bài lập trình trực tiếp cần buổi live. */
export const CLASS_WIDE_TYPE_OPTIONS = ASSIGNMENT_TYPE_OPTIONS.filter((o) => o.value !== "live_coding");

/** QA vòng 2 (D8): badge từng in thẳng enum `LIVE_CODING`; nay dùng nhãn tiếng Việt cùng nguồn với ô chọn. */
export const TYPE_LABEL = Object.fromEntries(ASSIGNMENT_TYPE_OPTIONS.map((o) => [o.value, o.label])) as Record<
  AssignmentType,
  string
>;

export const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string }[] = [
  { value: "easy", label: "Dễ" },
  { value: "medium", label: "Trung bình" },
  { value: "hard", label: "Khó" },
];
