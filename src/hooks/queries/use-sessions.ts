import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { describeScheduleError } from "@/lib/class-schedule-errors";
import { describeCheckInError } from "@/components/attendance/check-in-errors";
import { ApiError } from "@/lib/errors";
import { scheduleOverlapSummary, scheduleWarningsFrom } from "@/lib/schedule-overlap-warnings";
import { classScheduleKeys } from "@/hooks/queries/use-class-schedule";
import { orgBranchKeys } from "@/hooks/queries/org-branch-keys";
import { fetchAllPages } from "@/lib/fetch-all-pages";
import { describeCancelResult } from "@/lib/session-cancel-result";
import { allSkippedSummary, generateSessionsSummary, skippedFromErrorPayload } from "@/lib/generate-sessions-summary";
import {
  sessionService,
  CreateClassScheduleDTO,
  UpdateClassScheduleDTO,
  CreateClassSessionDTO,
  UpdateClassSessionDTO,
  GenerateSessionsDTO,
  MarkAttendanceDTO,
  BulkAttendanceDTO,
  UpdateAttendanceDTO,
  ReminderSetting,
  type ClassSession,
  type ClassSessionListResponse,
} from "@/services/session.service";

// ─── Query keys ────────────────────────────────────────────────────────────

export const sessionKeys = {
  all: ["sessions"] as const,
  schedules: (classId: string) => [...sessionKeys.all, "schedules", classId] as const,
  sessions: (classId: string) => [...sessionKeys.all, "sessions", classId] as const,
  session: (classId: string, sessionId: string) =>
    [...sessionKeys.all, "session", classId, sessionId] as const,
  attendances: (sessionId: string) => [...sessionKeys.all, "attendances", sessionId] as const,
  timetable: (classId: string) => [...sessionKeys.all, "timetable", classId] as const,
  myTimetable: () => [...sessionKeys.all, "my-timetable"] as const,
  myAttendances: () => [...sessionKeys.all, "my-attendances"] as const,
  reminders: () => [...sessionKeys.all, "reminders"] as const,
};

// ─── Class Schedules ───────────────────────────────────────────────────────

export function useClassSchedules(classId: string) {
  return useQuery({
    queryKey: sessionKeys.schedules(classId),
    queryFn: () => sessionService.getSchedules(classId),
    enabled: !!classId,
  });
}

/** Q5-T14: lưu thành công nhưng trùng giờ lớp khác -> toast cảnh báo (không chặn) thay cho toast thành công trơn. */
function notifyScheduleSaved(message: string, rawWarnings: unknown) {
  const warnings = scheduleWarningsFrom(rawWarnings);
  if (warnings.length > 0) toast.warning(message, { description: scheduleOverlapSummary(warnings), duration: 10000 });
  else toast.success(message);
}

/**
 * Tạo/sửa/xoá lịch tuần làm backend dời, xoá hoặc sinh các buổi của lớp: làm mới danh sách buổi, thời khoá biểu của lớp, thời
 * khoá biểu cá nhân (/me/timetable: học viên, giảng viên) và lịch tổng của tổ chức.
 */
function invalidateAfterScheduleEdit(queryClient: ReturnType<typeof useQueryClient>, classId: string) {
  queryClient.invalidateQueries({ queryKey: sessionKeys.schedules(classId) });
  queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
  queryClient.invalidateQueries({ queryKey: sessionKeys.timetable(classId) });
  queryClient.invalidateQueries({ queryKey: sessionKeys.myTimetable() });
  queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
  queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
}

export function useCreateSchedule(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateClassScheduleDTO) => sessionService.createSchedule(classId, data),
    onSuccess: (schedule) => {
      invalidateAfterScheduleEdit(queryClient, classId);
      notifyScheduleSaved("Đã tạo lịch học", schedule?.warnings);
    },
    onError: (err) => toast.error("Không thể tạo lịch học", { description: describeScheduleError(err, "schedule") }),
  });
}

export function useUpdateSchedule(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ scheduleId, data }: { scheduleId: string; data: UpdateClassScheduleDTO }) =>
      sessionService.updateSchedule(classId, scheduleId, data),
    onSuccess: (schedule) => {
      invalidateAfterScheduleEdit(queryClient, classId);
      notifyScheduleSaved("Đã cập nhật lịch học", schedule?.warnings);
    },
    onError: (err) => toast.error("Không thể cập nhật lịch học", { description: describeScheduleError(err, "schedule") }),
  });
}

export function useDeleteSchedule(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (scheduleId: string) => sessionService.deleteSchedule(classId, scheduleId),
    onSuccess: () => {
      invalidateAfterScheduleEdit(queryClient, classId);
      toast.success("Đã xoá lịch học");
    },
    onError: (err) => toast.error("Không thể xoá lịch học", { description: describeScheduleError(err, "schedule") }),
  });
}

export function useClassTimetable(classId: string) {
  return useQuery({
    queryKey: sessionKeys.timetable(classId),
    queryFn: () => sessionService.getClassTimetable(classId),
    enabled: !!classId,
  });
}

// ─── Class Sessions ────────────────────────────────────────────────────────

/** Backend giới hạn `page_size` tối đa 50 (lớn hơn bị reset về 20). */
const SESSION_PAGE_SIZE = 50;

/**
 * MỌI buổi học của lớp, đi hết các trang theo `total` (Q8-T06). Trước đây trang điểm danh chỉ lấy trang 1 (50 buổi cũ nhất)
 * nên lớp 104 buổi không chọn được buổi nào từ tháng 7. Backend trả buổi theo ngày tăng dần; thứ tự đó được giữ nguyên.
 */
export function useAllClassSessions(classId: string) {
  return useQuery({
    queryKey: [...sessionKeys.sessions(classId), "all"],
    queryFn: async (): Promise<ClassSessionListResponse> => {
      const { items, total } = await fetchAllPages<ClassSession>(async (page, pageSize) => {
        const res = await sessionService.getSessions(classId, { page, page_size: pageSize });
        return { items: res.sessions, total: res.total };
      }, SESSION_PAGE_SIZE);
      return { sessions: items, total, page: 1, page_size: items.length };
    },
    enabled: !!classId,
  });
}

export function useClassSession(classId: string, sessionId: string) {
  return useQuery({
    queryKey: sessionKeys.session(classId, sessionId),
    queryFn: () => sessionService.getSession(classId, sessionId),
    enabled: !!classId && !!sessionId,
  });
}

/** `inlineError`: lỗi nơi gọi tự hiện trong form (vd. trùng phòng) thì không bật toast. */
export function useCreateSession(classId: string, options: { inlineError?: (err: unknown) => boolean } = {}) {
  const queryClient = useQueryClient();
  const { inlineError } = options;
  return useMutation({
    mutationFn: (data: CreateClassSessionDTO) => sessionService.createSession(classId, data),
    onSuccess: () => {
      // Lịch tổng của tổ chức đọc buổi và phòng của buổi (GD1 W1d).
      queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
      queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
      toast.success("Đã tạo buổi học");
    },
    onError: (err) => {
      if (inlineError?.(err)) return;
      toast.error("Không thể tạo buổi học", { description: describeScheduleError(err, "session") });
    },
  });
}

/**
 * Buổi học lẻ / buổi bù giảng viên thêm từ Lịch giảng dạy: tạo BUỔI HỌC THẬT của lớp (`POST /classes/:classId/sessions`)
 * thay cho một phiên live trần, để buổi có điểm danh, phòng live tự mở từ T-15 và thông báo "phòng đã mở" như buổi
 * theo lịch. Lớp chọn trong form nên `classId` nằm trong biến của mutation.
 */
export function useCreateOneOffClassSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ classId, data }: { classId: string; data: CreateClassSessionDTO }) => sessionService.createSession(classId, data),
    onSuccess: (_session, { classId }) => {
      // Lịch tổng của tổ chức đọc buổi và phòng của buổi (GD1 W1d).
      queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
      queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
      // Thời khoá biểu (lịch giảng dạy/học viên) đọc buổi học từ đây.
      queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
      toast.success("Đã thêm buổi học", { description: "Phòng học trực tuyến tự mở 15 phút trước giờ bắt đầu." });
    },
    onError: (err) => toast.error("Không thể thêm buổi học", { description: describeScheduleError(err, "session") }),
  });
}

export function useGenerateSessions(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: GenerateSessionsDTO) => sessionService.generateSessions(classId, data),
    onSuccess: ({ sessions, skipped }) => {
      // Lịch tổng của tổ chức đọc buổi và phòng của buổi (GD1 W1d).
      queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
      queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
      const summary = generateSessionsSummary(sessions.length, skipped);
      // Có buổi bị bỏ qua thì dùng toast cảnh báo để giảng viên không tưởng đã đủ lịch.
      if (skipped.length > 0) toast.warning(summary);
      else toast.success(summary);
    },
    onError: (err) => {
      // backend#149: mọi ngày đều bị bỏ qua -> 409 kèm skipped[]; nói rõ lý do thay cho câu 409 chung.
      const skipped = err instanceof ApiError && err.status === 409 ? skippedFromErrorPayload(err.responseBody) : null;
      const description = skipped ? allSkippedSummary(skipped) : describeScheduleError(err, "generate");
      toast.error("Không thể sinh buổi học", { description });
    },
  });
}

export function useUpdateSession(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, data }: { sessionId: string; data: UpdateClassSessionDTO }) =>
      sessionService.updateSession(classId, sessionId, data),
    onSuccess: () => {
      // Lịch tổng của tổ chức đọc buổi và phòng của buổi (GD1 W1d).
      queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
      queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
      toast.success("Đã cập nhật buổi học");
    },
    onError: (err) => toast.error("Không thể cập nhật buổi học", { description: describeScheduleError(err, "session") }),
  });
}

export function useCancelSession(classId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, reason }: { sessionId: string; reason?: string }) =>
      sessionService.cancelSession(classId, sessionId, reason),
    onSuccess: (res) => {
      // Lịch tổng của tổ chức đọc buổi và phòng của buổi (GD1 W1d).
      queryClient.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
      queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
      // Lịch giảng dạy (/teacher/schedule) đọc buổi từ /me/timetable, không phải danh sách buổi của lớp.
      queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
      const description = describeCancelResult(res?.data);
      if (description) toast.success("Đã huỷ buổi học", { description });
      else toast.success("Đã huỷ buổi học");
    },
    onError: (err) => toast.error("Không thể huỷ buổi học", { description: describeScheduleError(err, "session") }),
  });
}

// ─── Session Attendance ────────────────────────────────────────────────────

export function useSessionAttendances(sessionId: string) {
  return useQuery({
    queryKey: sessionKeys.attendances(sessionId),
    queryFn: () => sessionService.getAttendances(sessionId),
    enabled: !!sessionId,
  });
}

/** Lưu điểm danh đổi tiến độ (attendance_count / attendance_complete) nằm trong danh sách buổi của lớp: làm mới mọi danh sách buổi. */
function invalidateSessionLists(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: [...sessionKeys.all, "sessions"] });
}

export function useMarkAttendance(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: MarkAttendanceDTO) => sessionService.markAttendance(sessionId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.attendances(sessionId) });
      invalidateSessionLists(queryClient);
      toast.success("Đã điểm danh");
    },
    onError: (err) => toast.error("Không thể điểm danh", { description: getErrorMessage(err) }),
  });
}

export function useBulkMarkAttendance(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: BulkAttendanceDTO) => sessionService.bulkMarkAttendance(sessionId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.attendances(sessionId) });
      invalidateSessionLists(queryClient);
      // Q4-T21: lưu điểm danh của một học viên cũng đi qua bulk, nên không nói "hàng loạt".
      toast.success("Đã lưu điểm danh");
    },
    onError: (err) => toast.error("Không thể điểm danh", { description: getErrorMessage(err) }),
  });
}

export function useUpdateAttendance(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ attendanceId, data }: { attendanceId: string; data: UpdateAttendanceDTO }) =>
      sessionService.updateAttendance(sessionId, attendanceId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.attendances(sessionId) });
      invalidateSessionLists(queryClient);
      toast.success("Đã cập nhật điểm danh");
    },
    onError: (err) => toast.error("Không thể cập nhật điểm danh", { description: getErrorMessage(err) }),
  });
}

export function useCheckIn(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => sessionService.checkIn(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.attendances(sessionId) });
      queryClient.invalidateQueries({ queryKey: sessionKeys.myAttendances() });
      toast.success("Đã check-in thành công");
    },
    onError: (err) => toast.error("Không thể check-in", { description: describeCheckInError(err, "check-in") }),
  });
}

export function useCheckOut(sessionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => sessionService.checkOut(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.attendances(sessionId) });
      queryClient.invalidateQueries({ queryKey: sessionKeys.myAttendances() });
      toast.success("Đã check-out thành công");
    },
    onError: (err) => toast.error("Không thể check-out", { description: describeCheckInError(err, "check-out") }),
  });
}

// ─── My Timetable & Attendance ─────────────────────────────────────────────

export function useMyTimetable(weekOffset?: number) {
  return useQuery({
    queryKey: [...sessionKeys.myTimetable(), weekOffset],
    queryFn: () => sessionService.getMyTimetable({ week_offset: weekOffset }),
  });
}

export function useMyAttendances(params?: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: [...sessionKeys.myAttendances(), params],
    queryFn: () => sessionService.getMyAttendances(params),
  });
}

/** Backend ép page_size tối đa 50 — xin lớn hơn cũng chỉ nhận 50. */
const MY_ATTENDANCE_MAX_PAGE_SIZE = 50;
/** Chặn trần số trang để một `total` hỏng không tạo vòng lặp vô hạn (50 × 100 = 5000 bản ghi). */
const MY_ATTENDANCE_MAX_PAGES = 100;

/**
 * TOÀN BỘ lịch sử điểm danh của học viên (mọi trang), để phần thống kê chuyên cần không
 * chỉ tính trên trang 1 (QA S3). Trang danh sách vẫn phân trang riêng qua `useMyAttendances`.
 */
export function useAllMyAttendances() {
  return useQuery({
    queryKey: [...sessionKeys.myAttendances(), "all"],
    queryFn: async () => {
      const first = await sessionService.getMyAttendancesPage(1, MY_ATTENDANCE_MAX_PAGE_SIZE);
      const total = first.total ?? first.attendances.length;
      const pageCount = Math.min(
        Math.ceil(total / MY_ATTENDANCE_MAX_PAGE_SIZE),
        MY_ATTENDANCE_MAX_PAGES
      );
      if (pageCount <= 1) return first.attendances;

      const rest = await Promise.all(
        Array.from({ length: pageCount - 1 }, (_, i) =>
          sessionService.getMyAttendancesPage(i + 2, MY_ATTENDANCE_MAX_PAGE_SIZE)
        )
      );
      return rest.reduce(
        (acc, page) => acc.concat(page.attendances),
        first.attendances.slice()
      );
    },
  });
}

// ─── Reminder Settings ─────────────────────────────────────────────────────

export function useReminderSettings() {
  return useQuery({
    queryKey: sessionKeys.reminders(),
    queryFn: () => sessionService.getReminderSettings(),
  });
}

export function useUpdateReminderSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: ReminderSetting) => sessionService.updateReminderSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: sessionKeys.reminders() });
      toast.success("Đã cập nhật cài đặt nhắc nhở");
    },
    onError: (err) => toast.error("Không thể cập nhật cài đặt", { description: getErrorMessage(err) }),
  });
}
