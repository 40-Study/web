import { personalEventService } from "@/services/personal-event.service";
import { assignmentService } from "@/services/assignment.service";
import { sessionEvaluationNoteService } from "@/services/session-evaluation-note.service";
import { teacherLeaveRequestService } from "@/services/teacher-leave-request.service";
import { sessionService } from "@/services/session.service";
import { startClassNowService } from "@/services/start-class-now.service";
import { invalidateAfterStartNow } from "@/hooks/queries/use-start-class-now";
import { queryClient } from "@/lib/query-client";
import { START_NOW_DEFAULT_DURATION, startedRoomHref } from "@/lib/start-class-now";
import type { AiChatAction } from "@/services/ai.service";
import { addHours, describeRange, describeSlot, toRfc3339 } from "./ai-action-time";

/** Các thẻ ghi dữ liệu (ngoài nhắn tin và duyệt đơn nghỉ) do `OperationActionCard` xử lý. */
export const OPERATION_KINDS = [
  "create_class_session",
  "reschedule_class_session",
  "cancel_class_session",
  "extend_assignment_deadline",
  "create_leave_request",
  "start_class_now",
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
  /** Làm lại an toàn (backend trả lại kết quả cũ): lỗi nào cũng cho thử lại, không cần giữ "có thể đã làm". */
  idempotent?: boolean;
  /** Chuyển trang sau khi làm xong (vd. vào phòng học vừa mở). */
  nextHref?: (result: unknown) => string | undefined;
  run: () => Promise<unknown>;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const MISSING = (what: string) => `Thẻ thiếu ${what}, không thể thực hiện. Hãy nhờ trợ lý đề xuất lại.`;
const noop = async () => undefined;

/** Ngày và giờ HH:MM của buổi học: Go trả date/start_time/end_time; thiếu thì lấy từ start_at/end_at (ISO). */
function slotOf(p: Record<string, unknown>) {
  const w = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim() : "");
  const iso = (k: string) => (w(k).match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/) ?? []).slice(1);
  const [sd, st] = iso("start_at");
  const [, et] = iso("end_at");
  return { date: w("date") || sd || "", start: w("start_time") || st || "", end: w("end_time") || et || "" };
}

function classPart(p: Record<string, unknown>) {
  const name = str(p.class_name);
  return name ? [`Lớp: ${name}`] : [];
}

/** Dựng thao tác cho một thẻ. Chỉ đọc dữ liệu thẻ; không gọi API cho đến khi `run()` được bấm. */
export function buildOperation(action: AiChatAction, text: string): Operation {
  const p: Record<string, unknown> = action.payload ?? {};
  const label = action.label;
  const classId = str(p.class_id) || (action.kind === "create_class_session" ? action.target_id : "");
  const slot = slotOf(p);
  const hasSlot = !!slot.date && !!slot.start && !!slot.end;
  const base = { title: label, confirmLabel: "Xác nhận", successText: "Đã thực hiện" };
  const classHref = classId ? `/teacher/classes/${classId}` : undefined;

  switch (action.kind as OperationKind) {
    case "create_class_session": {
      const missing = !classId ? MISSING("lớp học") : !hasSlot ? MISSING("giờ học") : undefined;
      const topic = str(p.topic) || str(p.title);
      return {
        ...base,
        title: label || "Thêm buổi học",
        confirmLabel: "Xác nhận thêm buổi",
        successText: "Đã thêm buổi học",
        lines: [...classPart(p), describeSlot(slot.date, slot.start, slot.end), ...(topic ? [`Chủ đề: ${topic}`] : [])].filter(Boolean),
        missing,
        href: classHref,
        run: missing
          ? noop
          : () =>
              sessionService.createSession(classId, {
                date: slot.date,
                start_time: slot.start,
                end_time: slot.end,
                ...(topic ? { topic } : {}),
              }),
      };
    }
    case "reschedule_class_session": {
      const missing = !classId ? MISSING("lớp học") : !hasSlot ? MISSING("giờ mới") : undefined;
      return {
        ...base,
        title: label || "Đổi giờ buổi học",
        confirmLabel: "Xác nhận đổi giờ",
        successText: "Đã đổi giờ buổi học",
        lines: [...classPart(p), `Giờ mới: ${describeSlot(slot.date, slot.start, slot.end)}`],
        missing,
        href: classHref,
        run: missing
          ? noop
          : () =>
              sessionService.updateSession(classId, action.target_id, {
                date: slot.date,
                start_time: slot.start,
                end_time: slot.end,
              }),
      };
    }
    case "cancel_class_session": {
      const missing = !classId ? MISSING("lớp học") : undefined;
      const reason = str(p.cancel_reason) || str(p.reason);
      const when = describeSlot(p.session_date, p.start_time, p.end_time) || describeSlot(slot.date, slot.start, slot.end);
      return {
        ...base,
        title: label || "Huỷ buổi học",
        confirmLabel: "Huỷ buổi học",
        successText: "Đã huỷ buổi học",
        destructive: true,
        lines: [...classPart(p), ...(when ? [`Buổi học: ${when}`] : []), ...(reason ? [`Lý do: ${reason}`] : [])],
        missing,
        href: classHref,
        run: missing ? noop : () => sessionService.cancelSession(classId, action.target_id, reason || undefined),
      };
    }
    case "extend_assignment_deadline": {
      const due = toRfc3339(str(p.end_time) || str(p.due_at));
      return {
        ...base,
        title: label || "Gia hạn bài tập",
        confirmLabel: "Xác nhận gia hạn",
        successText: "Đã gia hạn bài tập",
        lines: [
          ...(str(p.assignment_title) ? [`Bài tập: ${str(p.assignment_title)}`] : []),
          ...(str(p.previous_end_time) ? [`Hạn cũ: ${describeRange(p.previous_end_time)}`] : []),
          `Hạn mới: ${describeRange(due)}`,
          "Áp dụng cho cả lớp",
        ],
        missing: due ? undefined : MISSING("hạn nộp mới"),
        href: "/teacher/assignments",
        run: due ? () => assignmentService.update(action.target_id, { end_time: due }) : noop,
      };
    }
    case "create_leave_request": {
      const reason = text.trim();
      return {
        ...base,
        title: label || "Xin nghỉ dạy",
        confirmLabel: "Gửi đơn xin nghỉ",
        successText: "Đã gửi đơn xin nghỉ",
        lines: classPart(p),
        missing: !action.target_id ? MISSING("buổi học") : undefined,
        run: () => teacherLeaveRequestService.create({ session_id: action.target_id, reason }),
      };
    }
    case "start_class_now": {
      const missing = !classId ? MISSING("lớp học") : undefined;
      const minutes = Number(p.duration_minutes);
      const duration = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : START_NOW_DEFAULT_DURATION;
      const topic = str(p.topic);
      return {
        ...base,
        title: label || "Dạy ngay",
        confirmLabel: "Dạy ngay",
        successText: "Đã mở phòng học",
        lines: [...classPart(p), `Thời lượng: ${duration} phút`, ...(topic ? [`Chủ đề: ${topic}`] : []), "Mở phòng ngay bây giờ và vào phòng học"],
        missing,
        href: classHref,
        idempotent: true,
        nextHref: (result) => (result ? startedRoomHref(result as { livestream_id: string; join_url?: string }) : undefined),
        run: missing
          ? noop
          : async () => {
              const result = await startClassNowService.start(classId, { duration_minutes: duration, ...(topic ? { topic } : {}) });
              invalidateAfterStartNow(queryClient, classId);
              return result;
            },
      };
    }
    case "create_personal_event": {
      const title = str(p.title) || label;
      const start = str(p.start_time) || str(p.start_at);
      const end = str(p.end_time) || str(p.end_at) || (start ? addHours(start, 1) ?? "" : "");
      const startRfc = toRfc3339(start);
      const endRfc = toRfc3339(end);
      const note = str(p.description) || str(p.note);
      const missing = !title ? MISSING("tiêu đề") : !startRfc || !endRfc ? MISSING("giờ bắt đầu") : undefined;
      return {
        ...base,
        title: label || "Thêm vào lịch cá nhân",
        confirmLabel: "Thêm vào lịch",
        successText: "Đã thêm vào lịch cá nhân",
        lines: [title, describeRange(start, end), ...(note ? [note] : [])].filter(Boolean),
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
                ...(note ? { description: note } : {}),
              }),
      };
    }
    case "add_evaluation_note": {
      const childId = str(p.child_id);
      return {
        ...base,
        title: label || "Ghi chú vào đánh giá buổi học",
        confirmLabel: "Lưu ghi chú",
        successText: "Đã lưu ghi chú",
        lines: [],
        missing: !childId ? MISSING("học sinh") : undefined,
        run: childId ? () => sessionEvaluationNoteService.saveParentNote(childId, action.target_id, text.trim()) : noop,
      };
    }
  }
}
