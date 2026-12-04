/**
 * Session service — class sessions, attendance, timetable
 * Endpoints: /classes/:classId/schedules, /classes/:classId/sessions, /sessions/:id
 */

import { api } from "@/lib/api-client";
import type { SkippedSession } from "@/lib/generate-sessions-summary";
import type { ScheduleOverlapWarning } from "@/lib/schedule-overlap-warnings";

// ─── Types ──────────────────────────────────────────────────────────────────

// Class Schedule (recurring)
export interface ClassSchedule {
  id: string;
  class_id: string;
  day_of_week: number; // 0-6, Monday = 1
  start_time: string;
  end_time: string;
  room?: string;
  effective_from?: string;
  effective_until?: string;
  /** Backend trả; false = lịch đã tắt. */
  is_active?: boolean;
  /** Lịch tuần của "Xác nhận lịch": các buổi đã sinh sẵn. */
  materialized?: boolean;
  created_at?: string;
  /** Q5-T14 (C5): chỉ có ở phản hồi tạo/sửa; trùng giờ với lớp khác của giảng viên. Backend cũ không trả. */
  warnings?: ScheduleOverlapWarning[];
}

export interface CreateClassScheduleDTO {
  day_of_week: number;
  start_time: string;
  end_time: string;
  room?: string;
  effective_from?: string;
  effective_until?: string;
}

export interface UpdateClassScheduleDTO {
  start_time?: string;
  end_time?: string;
  room?: string;
  effective_from?: string;
  effective_until?: string;
}

// Class Session (individual)
export type SessionStatus = "scheduled" | "in_progress" | "completed" | "cancelled";

/**
 * Quyền của người đang gọi trên một buổi (dto.SessionViewerDTO); chỉ có ở chi tiết và danh sách buổi của lớp.
 * `can_mark_attendance` luôn true khi chưa tới giờ bắt đầu (backend chỉ từ chối lúc ghi: 422 ERR_SESSION_NOT_STARTED),
 * và false khi lớp đã lưu trữ. Backend cũ không trả `viewer`.
 */
export interface SessionViewer {
  teacher_role?: "primary" | "assistant" | "substitute" | "admin" | "manager";
  can_read_attendance: boolean;
  can_mark_attendance: boolean;
}

export interface ClassSession {
  id: string;
  class_id: string;
  schedule_id?: string;
  date: string;
  start_time: string;
  end_time: string;
  topic?: string;
  notes?: string;
  /** Backend mới tính theo giờ VN lúc đọc (scheduled | in_progress | completed | cancelled); backend cũ chỉ trả giá trị đã lưu. */
  status: SessionStatus;
  cancel_reason?: string;
  meeting_url?: string;
  created_at?: string;
  updated_at?: string;
  /** Tiến độ điểm danh: học viên đang học / số đã có dòng điểm danh. Backend cũ không trả. */
  student_count?: number;
  attendance_count?: number;
  /** Có học viên và mọi học viên đều đã có dòng điểm danh. Vắng = backend cũ (web tự suy trạng thái từ giờ). */
  attendance_complete?: boolean;
  viewer?: SessionViewer;
  /** Bài của khung chương trình mà buổi dạy (lịch xác nhận từ đề xuất; huỷ buổi thì bài dồn sang buổi sau). */
  lesson_id?: string;
  lesson_title?: string;
  section_id?: string;
  /** Buổi bù cho buổi đã huỷ có id này. */
  makeup_for_session_id?: string;
  /** Phòng riêng của buổi (lớp thuộc tổ chức); vắng = dùng phòng mặc định của lớp. */
  room_id?: string;
  /** Chỉ ở phản hồi tạo/sửa buổi của lớp tổ chức: trùng giờ cùng giảng viên / phòng (xem lib/session-conflict-warnings.ts). */
  warnings?: Array<{ type: "teacher" | "room"; resource_name: string; message: string }>;
}

/** Kết quả huỷ buổi (DELETE): số buổi sau đã dồn bài và buổi bù thêm ở cuối lịch. Backend cũ không trả. */
export interface SessionCancelResult {
  cancelled_session_id: string;
  shifted_sessions: number;
  makeup_session?: ClassSession;
  class_end_date?: string;
}

export interface ClassSessionListResponse {
  sessions: ClassSession[];
  total: number;
  page: number;
  page_size: number;
}

interface ClassSessionListApiResponse {
  data: ClassSession[];
  total: number;
  page: number;
  page_size: number;
}

export interface CreateClassSessionDTO {
  date: string;
  start_time: string;
  end_time: string;
  topic?: string;
  notes?: string;
  /** Phòng riêng của buổi (lớp thuộc tổ chức); bỏ trống = dùng phòng mặc định của lớp. */
  room_id?: string;
}

export interface UpdateClassSessionDTO {
  /** Đổi giờ: backend nhận cả ba trường (date YYYY-MM-DD, giờ HH:MM). */
  date?: string;
  start_time?: string;
  end_time?: string;
  topic?: string;
  notes?: string;
  status?: SessionStatus;
  /** Vắng = không đổi; "" = bỏ phòng riêng (dùng phòng của lớp); id = đổi sang phòng đó. */
  room_id?: string;
}

export interface GenerateSessionsDTO {
  start_date: string;
  end_date: string;
}

export interface GenerateSessionsResult {
  sessions: ClassSession[];
  /** Buổi không sinh được (trùng giờ lớp khác, hoặc ngày đã có buổi). */
  skipped: SkippedSession[];
}

// Session Attendance
export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface SessionAttendance {
  id: string;
  session_id: string;
  /**
   * Buổi học mà bản ghi thuộc về (QA5 S5-14): `GET /me/attendances` trả thêm hai trường này. Backend cũ không trả:
   * trang không dựng cột "Lớp" khi không dòng nào có.
   */
  class_name?: string;
  /** Lớp của buổi (backend mới); vắng ở backend cũ thì nơi dùng khớp theo `class_name`. */
  class_id?: string;
  session_title?: string;
  /**
   * Giờ BẮT ĐẦU theo lịch của buổi học, RFC3339 (QA7 S7-01, C15). Cột "Thời gian" của /my-attendance hiện mốc này;
   * backend cũ không trả thì rơi về `check_in_time ?? created_at`.
   */
  session_start_time?: string;
  student_id: string;
  status: AttendanceStatus;
  note?: string;
  check_in_time?: string;
  check_out_time?: string;
  late_minutes?: number;
  student?: {
    id: string;
    name: string;
    email?: string;
    avatar_url?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface MarkAttendanceDTO {
  student_id: string;
  status: AttendanceStatus;
  note?: string;
}

export interface BulkAttendanceDTO {
  attendances: MarkAttendanceDTO[];
}

export interface UpdateAttendanceDTO {
  status?: AttendanceStatus;
  note?: string;
  late_minutes?: number;
}

// Timetable
export interface TimetableEntry {
  id: string;
  class_id: string;
  class_name: string;
  course_name?: string;
  date: string;
  start_time: string;
  end_time: string;
  room?: string;
  topic?: string;
  status: SessionStatus;
  teacher_name?: string;
}

export interface TimetableResponse {
  entries: TimetableEntry[];
  week_start: string;
  week_end: string;
}

// Reminder Settings
export interface ReminderSetting {
  event_type: string;
  remind_before_minutes: number[];
  channels: string[];
  is_enabled: boolean;
}

type R<T> = { message: string; data: T };

// ─── Service ────────────────────────────────────────────────────────────────

export const sessionService = {
  // ── Class Schedules ───────────────────────────────────────────────────────

  /** POST /classes/:classId/schedules */
  createSchedule: (classId: string, data: CreateClassScheduleDTO) =>
    api.post<R<ClassSchedule>>(`/classes/${classId}/schedules`, data).then((r) => r.data.data),

  /** GET /classes/:classId/schedules */
  getSchedules: (classId: string) =>
    api.get<R<ClassSchedule[]>>(`/classes/${classId}/schedules`).then((r) => r.data.data),

  /** GET /classes/:classId/schedules/:scheduleId */
  getSchedule: (classId: string, scheduleId: string) =>
    api.get<R<ClassSchedule>>(`/classes/${classId}/schedules/${scheduleId}`).then((r) => r.data.data),

  /** PUT /classes/:classId/schedules/:scheduleId */
  updateSchedule: (classId: string, scheduleId: string, data: UpdateClassScheduleDTO) =>
    api
      .put<R<ClassSchedule>>(`/classes/${classId}/schedules/${scheduleId}`, data)
      .then((r) => r.data.data),

  /** DELETE /classes/:classId/schedules/:scheduleId */
  deleteSchedule: (classId: string, scheduleId: string) =>
    api.delete<R<null>>(`/classes/${classId}/schedules/${scheduleId}`).then((r) => r.data),

  /** GET /classes/:classId/timetable */
  getClassTimetable: (classId: string) =>
    api.get<R<TimetableResponse>>(`/classes/${classId}/timetable`).then((r) => r.data.data),

  // ── Class Sessions ────────────────────────────────────────────────────────

  /** POST /classes/:classId/sessions */
  createSession: (classId: string, data: CreateClassSessionDTO) =>
    api.post<R<ClassSession>>(`/classes/${classId}/sessions`, data).then((r) => r.data.data),

  /** POST /classes/:classId/sessions/generate — `skipped` nằm cạnh `data` (Q4-T06); backend cũ không gửi -> []. */
  generateSessions: (classId: string, data: GenerateSessionsDTO): Promise<GenerateSessionsResult> =>
    api
      .post<R<ClassSession[]> & { skipped?: SkippedSession[] }>(`/classes/${classId}/sessions/generate`, data)
      .then((r) => ({ sessions: r.data.data ?? [], skipped: r.data.skipped ?? [] })),

  /** GET /classes/:classId/sessions */
  getSessions: (classId: string, params?: { page?: number; page_size?: number }) =>
    api
      .get<R<ClassSessionListApiResponse>>(`/classes/${classId}/sessions`, {
        params,
      })
      .then(
        (r): ClassSessionListResponse => ({
          sessions: r.data.data.data,
          total: r.data.data.total,
          page: r.data.data.page,
          page_size: r.data.data.page_size,
        })
      ),

  /** GET /classes/:classId/sessions/:sessionId */
  getSession: (classId: string, sessionId: string) =>
    api.get<R<ClassSession>>(`/classes/${classId}/sessions/${sessionId}`).then((r) => r.data.data),

  /** PUT /classes/:classId/sessions/:sessionId */
  updateSession: (classId: string, sessionId: string, data: UpdateClassSessionDTO) =>
    api
      .put<R<ClassSession>>(`/classes/${classId}/sessions/${sessionId}`, data)
      .then((r) => r.data.data),

  /** DELETE /classes/:classId/sessions/:sessionId */
  cancelSession: (classId: string, sessionId: string, cancelReason?: string) =>
    api
      .delete<R<SessionCancelResult | null | undefined>>(`/classes/${classId}/sessions/${sessionId}`, {
        data: cancelReason ? { cancel_reason: cancelReason } : undefined,
      })
      .then((r) => r.data),

  // ── Session Attendance ────────────────────────────────────────────────────

  /** GET /sessions/:sessionId/attendances */
  getAttendances: (sessionId: string) =>
    api.get<R<SessionAttendance[]>>(`/sessions/${sessionId}/attendances`).then((r) => r.data.data),

  /** POST /sessions/:sessionId/attendances */
  markAttendance: (sessionId: string, data: MarkAttendanceDTO) =>
    api
      .post<R<SessionAttendance>>(`/sessions/${sessionId}/attendances`, data)
      .then((r) => r.data.data),

  /** POST /sessions/:sessionId/attendances/bulk */
  bulkMarkAttendance: (sessionId: string, data: BulkAttendanceDTO) =>
    api
      .post<R<SessionAttendance[]>>(`/sessions/${sessionId}/attendances/bulk`, data)
      .then((r) => r.data.data),

  /** PUT /sessions/:sessionId/attendances/:attendanceId */
  updateAttendance: (sessionId: string, attendanceId: string, data: UpdateAttendanceDTO) =>
    api
      .put<R<SessionAttendance>>(`/sessions/${sessionId}/attendances/${attendanceId}`, data)
      .then((r) => r.data.data),

  /** POST /sessions/:sessionId/check-in */
  checkIn: (sessionId: string) =>
    api.post<R<SessionAttendance>>(`/sessions/${sessionId}/check-in`, {}).then((r) => r.data.data),

  /** POST /sessions/:sessionId/check-out */
  checkOut: (sessionId: string) =>
    api.post<R<SessionAttendance>>(`/sessions/${sessionId}/check-out`, {}).then((r) => r.data.data),

  // ── My Timetable & Attendance ─────────────────────────────────────────────

  /** GET /me/timetable */
  getMyTimetable: (params?: { week_offset?: number }) =>
    api.get<R<TimetableResponse>>("/me/timetable", { params }).then((r) => r.data.data),

  /** GET /me/attendances */
  getMyAttendances: (params?: { page?: number; page_size?: number }) =>
    api
      .get<R<{ attendances: SessionAttendance[]; total: number }>>("/me/attendances", { params })
      .then((r) => r.data.data),

  /**
   * GET /me/attendances (một trang). Backend ép `page_size` tối đa 50 (schedule_service.go
   * GetMyAttendances) — xin lớn hơn cũng chỉ nhận 50.
   *
   * Dùng cho phần thống kê chuyên cần PHẢI phủ TOÀN BỘ lịch sử, không chỉ trang 1 (QA S3).
   */
  getMyAttendancesPage: (page: number, pageSize: number) =>
    api
      .get<R<{ attendances: SessionAttendance[]; total: number }>>("/me/attendances", {
        params: { page, page_size: pageSize },
      })
      .then((r) => r.data.data),

  // ── Reminder Settings ─────────────────────────────────────────────────────

  /** GET /reminders/settings */
  getReminderSettings: () =>
    api.get<R<ReminderSetting[]>>("/reminders/settings").then((r) => r.data.data),

  /** PUT /reminders/settings */
  updateReminderSettings: (data: ReminderSetting) =>
    api.put<R<ReminderSetting>>("/reminders/settings", data).then((r) => r.data.data),
};
