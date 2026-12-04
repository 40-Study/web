import { personalEventService } from "@/services/personal-event.service";
import { assignmentService } from "@/services/assignment.service";
import { sessionEvaluationNoteService } from "@/services/session-evaluation-note.service";
import { teacherLeaveRequestService } from "@/services/teacher-leave-request.service";
import { sessionService } from "@/services/session.service";
import type { AiChatAction } from "@/services/ai.service";
import { addHours, describeRange, toRfc3339, wallClock } from "./ai-action-time";

/** Các thẻ ghi dữ liệu (ngoài nhắn tin và duyệt đơn nghỉ) do `OperationActionCard` xử lý. */
export const OPERATION_KINDS = [
  "create_class_session",
  "reschedule_class_session",
  "cancel_class_session",
  "extend_assignment_deadline",
  "create_leave_request",
  "create_personal_event",
  "add_evaluation_note",
] as const;
export type OperationKind = (typeof OPERATION_KINDS)[number];
export const isOperationKind = (kind: string): kind is OperationKind =>
  (OPERATION_KINDS as readonly string[]).includes(kind);

export interface Operation {
  title: string;
  /** Các dòng tóm tắt việc sắp làm (giờ, lớp, nội dung): người dùng đọc rồi mới xác nhận. */
  lines: string[];
  confirmLabel: string;
  successText: string;
  /** Thao tác huỷ buổi học: kiểu nút đỏ và hộp xác nhận thêm một bước. */
  destructive?: boolean;
  /** Thiếu trường bắt buộc trong payload: không cho xác nhận. */
  missing?: string;
  href?: string;
  run: () => Promise<unknown>;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const MISSING = (what: string) => `Thẻ thiếu ${what}, không thể thực hiện. Hãy nhờ trợ lý đề xuất lại.`;
const noop = async () => undefined;

function classPart(p: Record<string, unknown>) {
  const name = str(p.class_name);
  return name ? [`Lớp: ${name}`] : [];
}

/** Dựng thao tác cho một thẻ. Chỉ đọc dữ liệu thẻ; không gọi API cho đến khi `run()` được bấm. */
export function buildOperation(action: AiChatAction, text: string): Operation {
  const p: Record<string, unknown> = action.payload ?? {};
  const label = action.label;
  const start = str(p.start_at);
  const end = str(p.end_at);
  const classId = str(p.class_id) || (action.kind === "create_class_session" ? action.target_id : "");
  const s = wallClock(start);
  const e = wallClock(end);
  const base = { title: label, confirmLabel: "Xác nhận", successText: "Đã thực hiện" };

  switch (action.kind as OperationKind) {
    case "create_class_session": {
      const missing = !classId ? MISSING("lớp học") : !s || !e ? MISSING("giờ học") : undefined;
      return {
        ...base,
        title: label || "Thêm buổi học",
        confirmLabel: "Xác nhận thêm buổi",
        successText: "Đã thêm buổi học",
        lines: [...classPart(p), describeRange(start, end), ...(str(p.title) ? [`Chủ đề: ${str(p.title)}`] : [])].filter(Boolean),
        missing,
        href: classId ? `/teacher/classes/${classId}` : undefined,
        run: missing
          ? noop
          : () =>
              sessionService.createSession(classId, {
                date: s!.date,
                start_time: s!.time,
                end_time: e!.time,
                ...(str(p.title) ? { topic: str(p.title) } : {}),
              }),
      };
    }
    case "reschedule_class_session": {
      const missing = !classId ? MISSING("lớp học") : !s || !e ? MISSING("giờ mới") : undefined;
      const before = describeRange(p.previous_start_at, p.previous_end_at);
      return {
        ...base,
        title: label || "Đổi giờ buổi học",
        confirmLabel: "Xác nhận đổi giờ",
        successText: "Đã đổi giờ buổi học",
        lines: [...classPart(p), ...(before ? [`Giờ cũ: ${before}`] : []), `Giờ mới: ${describeRange(start, end)}`],
        missing,
        href: classId ? `/teacher/classes/${classId}` : undefined,
        run: missing
          ? noop
          : () =>
              sessionService.updateSession(classId, action.target_id, {
                date: s!.date,
                start_time: s!.time,
                end_time: e!.time,
              }),
      };
    }
    case "cancel_class_session": {
      const missing = !classId ? MISSING("lớp học") : undefined;
      const when = describeRange(start, end);
      return {
        ...base,
        title: label || "Huỷ buổi học",
        confirmLabel: "Huỷ buổi học",
        successText: "Đã huỷ buổi học",
        destructive: true,
        lines: [...classPart(p), ...(when ? [`Buổi học: ${when}`] : []), ...(str(p.reason) ? [`Lý do: ${str(p.reason)}`] : [])],
        missing,
        href: classId ? `/teacher/classes/${classId}` : undefined,
        run: missing ? noop : () => sessionService.cancelSession(classId, action.target_id, str(p.reason) || undefined),
      };
    }
    case "extend_assignment_deadline": {
      const due = toRfc3339(str(p.due_at));
      const ids = Array.isArray(p.student_ids) ? (p.student_ids as string[]) : [];
      const was = describeRange(p.previous_due_at);
      return {
        ...base,
        title: label || "Gia hạn bài tập",
        confirmLabel: "Xác nhận gia hạn",
        successText: "Đã gia hạn bài tập",
        lines: [
          ...(str(p.assignment_title) ? [`Bài tập: ${str(p.assignment_title)}`] : []),
          ...(was ? [`Hạn cũ: ${was}`] : []),
          `Hạn mới: ${describeRange(p.due_at)}`,
          ids.length ? `Áp dụng cho ${ids.length} học sinh` : "Áp dụng cho cả lớp",
        ],
        missing: due ? undefined : MISSING("hạn nộp mới"),
        href: "/teacher/assignments",
        run: due
          ? () => assignmentService.bulkExtendDeadline({ assignment_id: action.target_id, new_due_at: due, ...(ids.length ? { student_ids: ids } : {}) })
          : noop,
      };
    }
    case "create_leave_request": {
      const sessionId = str(p.session_id) || action.target_id;
      const reason = text.trim();
      const when = describeRange(start, end);
      return {
        ...base,
        title: label || "Xin nghỉ dạy",
        confirmLabel: "Gửi đơn xin nghỉ",
        successText: "Đã gửi đơn xin nghỉ",
        lines: [...classPart(p), ...(when ? [`Buổi học: ${when}`] : [])],
        missing: !sessionId ? MISSING("buổi học") : !reason ? MISSING("lý do") : undefined,
        run: () =>
          teacherLeaveRequestService.create({
            session_id: sessionId,
            reason,
            ...(str(p.substitute_teacher_id) ? { substitute_teacher_id: str(p.substitute_teacher_id) } : {}),
          }),
      };
    }
    case "create_personal_event": {
      const title = str(p.title) || label;
      const endIso = end || (start ? addHours(start, 1) : null);
      const startRfc = toRfc3339(start);
      const endRfc = endIso ? toRfc3339(endIso) : null;
      const missing = !title ? MISSING("tiêu đề") : !startRfc || !endRfc ? MISSING("giờ bắt đầu") : undefined;
      return {
        ...base,
        title: label || "Thêm vào lịch cá nhân",
        confirmLabel: "Thêm vào lịch",
        successText: "Đã thêm vào lịch cá nhân",
        lines: [title, describeRange(start, endIso), ...(str(p.note) ? [str(p.note)] : [])].filter(Boolean),
        missing,
        href: "/schedule",
        run: missing
          ? noop
          : () =>
              personalEventService.create({
                title,
                start_time: startRfc!,
                end_time: endRfc!,
                is_all_day: false,
                ...(str(p.note) ? { description: str(p.note) } : {}),
              }),
      };
    }
    case "add_evaluation_note": {
      const childId = str(p.child_id);
      const note = text.trim();
      return {
        ...base,
        title: label || "Ghi chú vào đánh giá buổi học",
        confirmLabel: "Lưu ghi chú",
        successText: "Đã lưu ghi chú",
        lines: [],
        missing: !childId ? MISSING("học sinh") : undefined,
        run: childId ? () => sessionEvaluationNoteService.saveParentNote(childId, action.target_id, note) : noop,
      };
    }
  }
}
