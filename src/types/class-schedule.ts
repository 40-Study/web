/**
 * Class schedule type definitions
 */

export interface ClassSchedule {
  id: string;
  class_id: string;
  title?: string;
  day_of_week: number; // 0 = Sunday, 6 = Saturday
  /** "HH:mm" hoặc timestamp ISO (/me/timetable trả ISO) — đọc qua `lib/schedule-time`. */
  start_time: string;
  /** "HH:mm" hoặc timestamp ISO (/me/timetable trả ISO) — đọc qua `lib/schedule-time`. */
  end_time: string;
  room?: string;
  teacher_id?: string;
  teacher_name?: string;
  start_date?: string; // ISO date
  end_date?: string;   // ISO date
  created_at: string;
  updated_at: string;
}

export interface CreateClassScheduleDTO {
  class_id: string;
  title?: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room?: string;
  teacher_id?: string;
  start_date?: string;
  end_date?: string;
}

export interface UpdateClassScheduleDTO extends Partial<Omit<CreateClassScheduleDTO, "class_id">> {}

export interface ClassScheduleFilters {
  class_id?: string;
  teacher_id?: string;
  start_date?: string;
  end_date?: string;
}

/**
 * Khớp internal/dto/scheduleDTO.go#TimetableEntryDTO — dữ liệu thật từ
 * GET /me/timetable. Không có "title"/"teacher_name" như ClassSchedule
 * (bản cũ gọi endpoint /class-schedules/my không tồn tại — xem H1).
 */
export interface TimetableEntry {
  session_id?: string;
  schedule_id?: string;
  class_name: string;
  class_id: string;
  day_of_week: number;
  date?: string;
  start_time: string;
  end_time: string;
  room?: string;
  topic?: string;
  /** Ghi chú của buổi học cụ thể (mô tả, địa điểm giảng viên nhập khi thêm buổi lẻ/buổi bù); vắng khi không có. */
  notes?: string | null;
  status: string;
  /** Khoảng ngày hiệu lực của lịch lặp tuần (YYYY-MM-DD); chỉ có ở mục lịch lặp (schedule_id). */
  effective_from?: string;
  effective_until?: string;
  /** Tổ chức sở hữu lớp; vắng hoặc null = lớp cá nhân (dạy tự do) của giảng viên. */
  organization_id?: string | null;
  /** Tên tổ chức; vắng khi lớp cá nhân hoặc tổ chức đã bị xoá (vẫn còn organization_id). */
  organization_name?: string | null;
  /** Tên giảng viên dạy buổi/lịch (phụ huynh xem lịch của con); backend chưa luôn trả, vắng thì không hiện. */
  teacher_name?: string | null;
  /** Phòng live của buổi (backend tự tạo từ T-15 trước giờ học); vắng/null khi buổi chưa có phòng. */
  livestream_session_id?: string | null;
  /** Trạng thái phòng live: scheduled | live | ended | cancelled; vắng khi chưa có phòng. */
  livestream_status?: string | null;
}

/**
 * Lọc `GET /me/timetable` theo nguồn lớp: "personal" = chỉ lớp cá nhân, chuỗi khác = id tổ chức.
 * Không truyền = mọi lớp. Kiểm tra trùng giờ ở backend vẫn tính trên toàn bộ lịch của giảng viên.
 */
export type TimetableSourceFilter = "personal" | (string & {});

/**
 * Buổi sinh từ lịch lặp tuần đã bị huỷ (khớp dto.TimetableOccurrenceDTO). Backend không trả buổi huỷ ở `entries`,
 * nên đây là cách duy nhất để web biết ngày nào của lịch lặp không còn buổi học.
 */
export interface TimetableOccurrence {
  schedule_id: string;
  /** YYYY-MM-DD */
  date: string;
}
