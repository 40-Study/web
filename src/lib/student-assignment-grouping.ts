/**
 * Gom bài tập cho trang "Bài tập của tôi" của học viên: tab theo việc cần làm, nhóm theo hạn, lọc lớp + tìm tên.
 * Toàn hàm thuần nhận `now` nên test ghim được đồng hồ. Trạng thái mở/đóng đọc từ `lib/assignment-status.ts`
 * (một nguồn luật hiển thị), file này chỉ xếp bài vào tab và nhóm.
 */

import { classifyAssignment, effectiveEndTime, isPastDue, type AssignmentStatus } from "@/lib/assignment-status";
import { hasSubmitted } from "@/lib/assignment-submission";
import { foldSearchText } from "@/lib/text-search";
import type { AssignmentResponseDTO } from "@/services/assignment.service";

/** `class_name` do backend gắn kèm khi có; vắng thì ẩn dòng lớp (không tra thêm, không bao giờ hiện id lớp). */
export type StudentAssignment = AssignmentResponseDTO & { class_name?: string | null };

export type AssignmentTab = "todo" | "submitted" | "upcoming" | "closed";
export const ASSIGNMENT_TABS: { key: AssignmentTab; label: string }[] = [
  { key: "todo", label: "Cần làm" },
  { key: "submitted", label: "Đã nộp" },
  { key: "upcoming", label: "Chưa mở" },
  { key: "closed", label: "Đã đóng" },
];

/** Đọc `?tab=`: giá trị lạ hoặc vắng -> "Cần làm". */
export function parseAssignmentTab(value: string | null | undefined): AssignmentTab {
  return ASSIGNMENT_TABS.find((t) => t.key === value)?.key ?? "todo";
}

export interface ClassifiedAssignment {
  item: StudentAssignment;
  status: AssignmentStatus;
  /** Quá hạn chính nhưng còn nhận bài muộn. */
  pastDue: boolean;
  submitted: boolean;
  tab: AssignmentTab;
}

/**
 * Mỗi bài vào ĐÚNG MỘT tab: đã nộp -> Đã nộp (kể cả khi đã đóng); chưa nộp thì theo trạng thái: chưa mở -> Chưa mở,
 * đã đóng -> Đã đóng, còn nhận bài (kể cả nộp muộn) -> Cần làm.
 */
export function classifyForStudent(item: StudentAssignment, now: Date): ClassifiedAssignment {
  const status = classifyAssignment(item, now);
  const submitted = hasSubmitted(item);
  const tab: AssignmentTab = submitted ? "submitted" : status === "upcoming" ? "upcoming" : status === "ended" ? "closed" : "todo";
  return { item, status, pastDue: isPastDue(item, now), submitted, tab };
}

const time = (iso?: string | null) => {
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? null : ms;
};

/** Sắp theo từng tab: cần làm = hạn gần nhất trước (không hạn xuống cuối); đã nộp = mới nộp trước; chưa mở = mở sớm trước; đã đóng = mới đóng trước. */
export function sortForTab(list: ClassifiedAssignment[], tab: AssignmentTab): ClassifiedAssignment[] {
  const FAR = Number.MAX_SAFE_INTEGER;
  const key = (c: ClassifiedAssignment): number => {
    switch (tab) {
      case "todo":
        return time(effectiveEndTime(c.item)) ?? FAR;
      case "submitted":
        return -(time(c.item.my_submission?.submitted_at) ?? 0);
      case "upcoming":
        return time(c.item.start_time) ?? time(effectiveEndTime(c.item)) ?? FAR;
      case "closed":
        return -(time(effectiveEndTime(c.item)) ?? 0);
    }
  };
  return [...list].sort((a, b) => key(a) - key(b) || a.item.title.localeCompare(b.item.title, "vi"));
}

export type DueGroupKey = "overdue" | "today" | "week" | "later";
export const DUE_GROUP_LABELS: Record<DueGroupKey, string> = {
  overdue: "Quá hạn, còn nộp muộn",
  today: "Hôm nay",
  week: "Tuần này",
  later: "Sau đó",
};

const vnYmd = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const dayNumber = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

const VN_OFFSET_MS = 7 * 3_600_000;
const DAY_MS = 86_400_000;
/** Thứ trong tuần của một số ngày (đếm từ 1970-01-01, thứ Năm): 0 = thứ Hai ... 6 = Chủ nhật. */
const weekdayFromMonday = (day: number) => (((day + 3) % 7) + 7) % 7;

/**
 * Nhóm hạn của một bài cần làm: quá hạn / cùng ngày VN / phần còn lại của tuần lịch này (đến hết Chủ nhật, giờ VN) /
 * sau đó (kể cả không có hạn). Hạn đúng 00:00 là "hết ngày hôm trước" nên tính vào ngày trước đó.
 */
export function dueGroupOf(c: ClassifiedAssignment, now: Date): DueGroupKey {
  if (c.pastDue) return "overdue";
  const end = time(effectiveEndTime(c.item));
  if (end === null) return "later";
  const effectiveEnd = (end + VN_OFFSET_MS) % DAY_MS === 0 ? end - 1 : end;
  const today = dayNumber(vnYmd(now.getTime()));
  const days = dayNumber(vnYmd(effectiveEnd)) - today;
  if (days <= 0) return "today";
  return days <= 6 - weekdayFromMonday(today) ? "week" : "later";
}

/** Bài cần làm đã sắp theo hạn, chia nhóm theo thứ tự Quá hạn, Hôm nay, Tuần này, Sau đó; bỏ nhóm rỗng. */
export function groupTodoByDue(todo: ClassifiedAssignment[], now: Date): { key: DueGroupKey; items: ClassifiedAssignment[] }[] {
  const order: DueGroupKey[] = ["overdue", "today", "week", "later"];
  const sorted = sortForTab(todo, "todo");
  return order
    .map((key) => ({ key, items: sorted.filter((c) => dueGroupOf(c, now) === key) }))
    .filter((g) => g.items.length > 0);
}

/** Số bài mỗi tab, tính trên danh sách ĐÃ lọc lớp/từ khoá để số trên tab khớp nội dung. */
export function countByTab(list: ClassifiedAssignment[]): Record<AssignmentTab, number> {
  const counts: Record<AssignmentTab, number> = { todo: 0, submitted: 0, upcoming: 0, closed: 0 };
  for (const c of list) counts[c.tab] += 1;
  return counts;
}


/** Lọc phía client: theo lớp (`classId`, "" = mọi lớp) và từ khoá trong tên bài/tên lớp (không phân biệt hoa thường, dấu). */
export function filterAssignments(
  list: ClassifiedAssignment[],
  opts: { classId?: string; query?: string; classNameOf: (a: StudentAssignment) => string | undefined },
): ClassifiedAssignment[] {
  const q = foldSearchText(opts.query ?? "");
  return list.filter((c) => {
    if (opts.classId && c.item.class_id !== opts.classId) return false;
    if (!q) return true;
    return foldSearchText(`${c.item.title} ${opts.classNameOf(c.item) ?? ""}`).includes(q);
  });
}

/** Mô tả dưới tiêu đề: "3 bài cần làm · 1 quá hạn còn nộp muộn"; không có việc thì nói rõ. */
export function todoSummary(list: ClassifiedAssignment[]): string {
  const todo = list.filter((c) => c.tab === "todo");
  if (todo.length === 0) return "Bạn không có bài tập nào cần làm.";
  const overdue = todo.filter((c) => c.pastDue).length;
  return overdue > 0 ? `${todo.length} bài cần làm · ${overdue} quá hạn còn nộp muộn` : `${todo.length} bài cần làm`;
}

/**
 * Loại câu hỏi của bài: trắc nghiệm / tự luận / code. Nguồn chính là `starter_code` dạng JSON `{"type": ...}` (bài tạo trong
 * phòng live có `language` rỗng), cùng cách `AssignmentWorkOverlay` đọc; thiếu thì rơi về quy ước `language`
 * (`["json"]` = trắc nghiệm, `["text"]` = tự luận, còn lại là code).
 */
export function assignmentQuestionKind(a: Pick<StudentAssignment, "language"> & Partial<Pick<StudentAssignment, "starter_code">>): "quiz" | "essay" | "code" | "unknown" {
  let declared: unknown;
  const raw = a.starter_code?.trim();
  if (raw?.startsWith("{")) {
    try {
      declared = JSON.parse(raw)?.type;
    } catch {
      declared = undefined;
    }
  }
  const langs = a.language ?? [];
  if (declared === "multiple_choice" || (langs.length === 1 && langs[0] === "json")) return "quiz";
  if (declared === "essay" || (langs.length === 1 && langs[0] === "text")) return "essay";
  return langs.length === 0 ? "unknown" : "code";
}

/** Nhãn loại bài hiện trên dòng. Bài dự án ghi thêm "Dự án". */
export function assignmentKindLabel(a: Pick<StudentAssignment, "language" | "type"> & Partial<Pick<StudentAssignment, "starter_code">>): string {
  const langs = a.language ?? [];
  const prefix = a.type === "project" ? "Dự án · " : "";
  const kind = assignmentQuestionKind(a);
  if (kind === "quiz") return `${prefix}Trắc nghiệm`;
  if (kind === "essay") return `${prefix}Tự luận`;
  if (kind === "unknown") return a.type === "project" ? "Dự án" : "Bài tập";
  return `${prefix}Code · ${langs.length > 2 ? `${langs.slice(0, 2).join(", ")} +${langs.length - 2}` : langs.join(", ")}`;
}
