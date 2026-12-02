/**
 * Lịch lớp theo khung chương trình (backend PR feat/class-schedule-proposal):
 * - POST /schedule-proposals: ngày bắt đầu + lịch tuần -> số buổi, ngày kết thúc, buổi nào bài nào. Không lưu gì.
 * - POST /classes/:classId/schedule-plan: lưu lịch tuần + sinh các buổi (đã sửa) trong một lần.
 */

import { api } from "@/lib/api-client";
import type { ClassSchedule, ClassSession } from "@/services/session.service";

/** Một khung giờ của lịch tuần: 0 = Chủ nhật ... 6 = Thứ bảy, giờ "HH:MM" (giờ Việt Nam). */
export interface WeeklySlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
  room?: string;
}

export interface ProposedLesson {
  id: string;
  title: string;
  section_id: string;
  section_title: string;
}

export interface ProposedSession {
  session_number: number;
  date: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room?: string;
  lesson_id?: string;
  lesson_title?: string;
  section_id?: string;
  lessons: ProposedLesson[];
  /** Trùng giờ buổi đã có của lớp hoặc của giảng viên lớp (chỉ khi đề xuất cho lớp đã có). */
  conflict: boolean;
}

export interface ScheduleProposal {
  course_id: string;
  class_id?: string;
  start_date: string;
  end_date: string;
  lesson_count: number;
  lessons_per_session: number;
  session_count: number;
  slots: WeeklySlot[];
  sessions: ProposedSession[];
}

export interface ScheduleProposalRequest {
  class_id?: string;
  course_id?: string;
  start_date: string;
  slots: WeeklySlot[];
  lessons_per_session?: number;
}

export interface ConfirmSession {
  date: string;
  start_time: string;
  end_time: string;
  lesson_id?: string;
  room?: string;
}

export interface ConfirmSchedulePlanRequest {
  start_date: string;
  slots: WeeklySlot[];
  sessions: ConfirmSession[];
}

export interface ConfirmSchedulePlanResult {
  class_id: string;
  start_date: string;
  end_date: string;
  session_count: number;
  schedules: ClassSchedule[];
  sessions: ClassSession[];
}

type R<T> = { data: T; message?: string };

export const schedulePlanService = {
  propose: (req: ScheduleProposalRequest) =>
    api.post<R<ScheduleProposal>>("/schedule-proposals", req).then((r) => r.data.data),

  confirm: (classId: string, req: ConfirmSchedulePlanRequest) =>
    api.post<R<ConfirmSchedulePlanResult>>(`/classes/${classId}/schedule-plan`, req).then((r) => r.data.data),
};
