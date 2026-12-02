/**
 * Bản nháp lịch theo khung chương trình ở form tạo lớp: lịch tuần, các buổi của bản đề xuất mà giảng viên sửa trước khi
 * "Xác nhận lịch". Luật khớp backend (schedule_proposal.go, schedule_plan_confirm.go): giờ kết thúc sau giờ bắt đầu, hai
 * khung cùng thứ không giao nhau, buổi không trước hôm nay / ngày bắt đầu, hai buổi cùng ngày không trùng giờ.
 */

import type { ConfirmSchedulePlanRequest, ProposedLesson, ScheduleProposal, WeeklySlot } from "@/services/schedule-plan.service";

export interface PlanRow {
  key: string;
  date: string;
  start_time: string;
  end_time: string;
  lesson_id: string;
  /** Backend báo buổi đề xuất trùng giờ buổi dạy khác của giảng viên; sửa ngày/giờ thì bỏ cờ (backend kiểm lại khi xác nhận). */
  conflict?: boolean;
}

/** Lỗi của từng khung lịch tuần (theo vị trí), null khi hợp lệ. */
export function validateSlots(slots: WeeklySlot[]): (string | null)[] {
  return slots.map((slot, i) => {
    if (!slot.start_time || !slot.end_time) return "Chọn giờ bắt đầu và kết thúc";
    if (slot.end_time <= slot.start_time) return "Giờ kết thúc phải sau giờ bắt đầu";
    const clash = slots.some(
      (other, j) => j !== i && other.day_of_week === slot.day_of_week && other.start_time < slot.end_time && slot.start_time < other.end_time,
    );
    return clash ? "Trùng giờ với một khung khác cùng thứ" : null;
  });
}

export function rowsFromProposal(p: ScheduleProposal): PlanRow[] {
  return p.sessions.map((s) => ({
    key: `p${s.session_number}`,
    date: s.date,
    start_time: s.start_time.slice(0, 5),
    end_time: s.end_time.slice(0, 5),
    lesson_id: s.lesson_id ?? "",
    conflict: s.conflict,
  }));
}

/** Mọi bài của khoá theo thứ tự học (gom từ bản đề xuất), cho ô chọn bài của từng buổi. */
export function lessonOptions(p: ScheduleProposal): ProposedLesson[] {
  const seen = new Set<string>();
  const out: ProposedLesson[] = [];
  for (const s of p.sessions) {
    for (const l of s.lessons) {
      if (!seen.has(l.id)) {
        seen.add(l.id);
        out.push(l);
      }
    }
  }
  return out;
}

/** Lỗi của từng buổi (theo vị trí), null khi hợp lệ. `today` và `startDate` dạng YYYY-MM-DD. */
export function validateRows(rows: PlanRow[], startDate: string, today: string): (string | null)[] {
  return rows.map((row, i) => {
    if (!row.date) return "Chọn ngày";
    if (row.date < today) return "Ngày đã qua";
    if (startDate && row.date < startDate) return "Trước ngày bắt đầu";
    if (!row.start_time || !row.end_time) return "Chọn giờ";
    if (row.end_time <= row.start_time) return "Giờ kết thúc phải sau giờ bắt đầu";
    if (row.conflict) return "Trùng giờ một buổi bạn đang dạy, hãy đổi ngày hoặc giờ";
    const clash = rows.some(
      (other, j) => j !== i && other.date === row.date && other.start_time < row.end_time && row.start_time < other.end_time,
    );
    return clash ? "Trùng giờ với buổi khác" : null;
  });
}

/** Sửa một buổi; đổi ngày hoặc giờ thì bỏ cờ trùng lịch của bản đề xuất. */
export function patchRow(row: PlanRow, patch: Partial<PlanRow>): PlanRow {
  const moved = patch.date !== undefined || patch.start_time !== undefined || patch.end_time !== undefined;
  return { ...row, ...patch, conflict: moved ? false : row.conflict };
}

/** Ngày buổi sớm nhất ("" khi chưa có buổi). */
export function planStartDate(rows: PlanRow[]): string {
  return rows.reduce((min, r) => (r.date && (min === "" || r.date < min) ? r.date : min), "");
}

/** Ngày buổi muộn nhất ("" khi chưa có buổi). */
export function planEndDate(rows: PlanRow[]): string {
  return rows.reduce((max, r) => (r.date > max ? r.date : max), "");
}

export function toConfirmRequest(startDate: string, slots: WeeklySlot[], rows: PlanRow[]): ConfirmSchedulePlanRequest {
  return {
    start_date: startDate,
    slots,
    sessions: rows.map((r) => ({
      date: r.date,
      start_time: r.start_time,
      end_time: r.end_time,
      lesson_id: r.lesson_id || undefined,
    })),
  };
}
