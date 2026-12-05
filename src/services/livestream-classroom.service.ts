/**
 * Livestream classroom service — session management, participants, chat, assignments, whiteboard
 * Legacy classroom-specific endpoints used by (classroom) app group
 */

import { api } from "@/lib/api-client";
import { livestreamService } from "@/services/livestream.service";
import { assignmentService, type AssignmentResponseDTO } from "@/services/assignment.service";

/**
 * Backend mặc định page_size=20; lấy rộng hơn để trang tổng hợp bài tập không mất buổi
 * cũ. Đã thử GET /livestream?page_size=100 trên backend local → 200.
 */
const SESSION_PAGE_SIZE = 100;

export interface LivestreamSession {
  id: string;
  room_name: string;
  title: string;
  class_id: string;
  host_id: string;
  status: "scheduled" | "live" | "ended";
  started_at?: string;
  ended_at?: string;
  participant_count: number;
}

export interface Participant {
  id: string;
  user_id: string;
  name: string;
  avatar?: string;
  role: "host" | "co-host" | "participant";
  is_muted: boolean;
  is_video_on: boolean;
  joined_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  sender_id: string;
  sender_name: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
}

/**
 * Bài tập của buổi live — đúng shape backend trả (SSOT ở assignment.service).
 * Interface cũ ở đây tự bịa `language: string` + `test_cases`, backend trả
 * `language: string[]` và không kèm test case trong danh sách.
 */
export type Assignment = AssignmentResponseDTO;

export interface TestCase {
  id: string;
  input: string;
  expected_output: string;
  is_hidden: boolean;
}

export interface Submission {
  id: string;
  assignment_id: string;
  user_id: string;
  user_name: string;
  code: string;
  language: string;
  verdict: "pending" | "accepted" | "wrong_answer" | "time_limit" | "runtime_error" | "compile_error" | "system_error";
  passed_tests: number;
  total_tests: number;
  execution_time?: number;
  submitted_at: string;
}

export interface CreateSessionDTO {
  title: string;
  class_id: string;
  scheduled_at?: string;
}

export interface CreateAssignmentDTO {
  title: string;
  description?: string;
  language: string;
  starter_code?: string;
  test_cases: Omit<TestCase, "id">[];
  time_limit?: number;
}

export const livestreamClassroomService = {
  // Sessions
  /**
   * GET /livestream trả raw `{data: [...], total, page, page_size}` — KHÔNG có `data.sessions`
   * (đọc sai khiến "Bài tập của tôi" luôn rỗng). Dùng chung `livestreamService.list` để khỏi
   * lặp logic parse. Backend bỏ qua `class_id` nên lọc theo lớp ở client.
   */
  listSessions: (classId?: string) =>
    livestreamService
      .list({ pageSize: SESSION_PAGE_SIZE })
      .then((r) => (r.data ?? []).filter((s) => !classId || s.class_id === classId)),

  getSession: (id: string) =>
    api
      .get<{ message: string; data: LivestreamSession }>(`/livestream/${id}`)
      .then((r) => r.data.data),

  createSession: (data: CreateSessionDTO) =>
    api
      .post<{ message: string; data: LivestreamSession }>("/livestream", data)
      .then((r) => r.data.data),

  startSession: (id: string) =>
    api
      .post<{ message: string; data: LivestreamSession }>(`/livestream/${id}/start`, {})
      .then((r) => r.data.data),

  endSession: (id: string) =>
    api
      .post<{ message: string; data: LivestreamSession }>(`/livestream/${id}/end`, {})
      .then((r) => r.data.data),

  // Participants
  getParticipants: (sessionId: string) =>
    api
      .get<{ message: string; data: { participants: Participant[] } }>(
        `/livestream/${sessionId}/participants`
      )
      .then((r) => r.data.data.participants),

  /**
   * POST /livestream/:sessionId/mute — backend nhận `dto.ModerationActionDTO`
   * (`{user_id, action, reason?, duration?}`), không phải `{participant_id}`.
   * Lời gọi cũ gửi sai shape nên luôn 400 từ trước PR #59, không phải hồi quy
   * (issue #58 review vòng 2, §7.3) — chưa component nào gọi hàm này nên
   * không lộ lỗi ở runtime.
   */
  muteParticipant: (sessionId: string, userId: string, source: "microphone" | "camera" = "microphone") =>
    api
      .post<{ message: string }>(`/livestream/${sessionId}/mute`, {
        user_id: userId,
        action: "mute",
        source,
      })
      .then((r) => r.data),

  /** POST /livestream/:sessionId/kick — cùng lý do sửa shape như muteParticipant ở trên. */
  kickParticipant: (sessionId: string, userId: string) =>
    api
      .post<{ message: string }>(`/livestream/${sessionId}/kick`, {
        user_id: userId,
        action: "kick",
      })
      .then((r) => r.data),

  // Chat
  getMessages: (sessionId: string, limit?: number) =>
    api
      .get<{ message: string; data: { messages: ChatMessage[] } }>(
        `/chat/${sessionId}/messages`,
        { params: limit ? { limit } : {} }
      )
      .then((r) => r.data.data.messages),

  sendMessage: (sessionId: string, content: string) =>
    api
      .post<{ message: string; data: ChatMessage }>(`/chat/${sessionId}/send`, { content })
      .then((r) => r.data.data),

  pinMessage: (sessionId: string, messageId: string) =>
    api
      .post<{ message: string }>(`/chat/${sessionId}/messages/${messageId}/pin`, {})
      .then((r) => r.data),

  deleteMessage: (sessionId: string, messageId: string) =>
    api
      .delete<{ message: string }>(`/chat/${sessionId}/messages/${messageId}`)
      .then((r) => r.data),

  // Assignments
  /**
   * GET /assignments?session_id= trả raw `{data: [...], total, page, page_size}` — KHÔNG có
   * `data.assignments`. Dùng chung `assignmentService.getBySession` (trang giáo viên dùng đúng).
   */
  getAssignments: (sessionId: string): Promise<Assignment[]> =>
    assignmentService.getBySession(sessionId).then((r) => r.data ?? []),

  createAssignment: (sessionId: string, data: CreateAssignmentDTO) =>
    api
      .post<{ message: string; data: Assignment }>("/assignments", {
        ...data,
        session_id: sessionId,
      })
      .then((r) => r.data.data),

  publishAssignment: (assignmentId: string) =>
    api
      .post<{ message: string }>(`/assignments/${assignmentId}/publish`, {})
      .then((r) => r.data),

  // Submissions
  submitCode: (assignmentId: string, code: string, language: string) =>
    api
      .post<{ message: string; data: Submission }>("/submissions", {
        assignment_id: assignmentId,
        code,
        language,
      })
      .then((r) => r.data.data),

  runCode: (code: string, language: string, input?: string) =>
    api
      .post<{ message: string; data: { output: string; error?: string; execution_time: number } }>(
        "/submissions/run",
        { code, language, input }
      )
      .then((r) => r.data.data),

  getSubmission: (id: string) =>
    api
      .get<{ message: string; data: Submission }>(`/submissions/${id}`)
      .then((r) => r.data.data),

  getSubmissions: (assignmentId: string) =>
    api
      .get<{ message: string; data: { submissions: Submission[] } }>("/submissions", {
        params: { assignment_id: assignmentId },
      })
      .then((r) => r.data.data.submissions),

  // Whiteboard
  getWhiteboard: (sessionId: string) =>
    api
      .get<{ message: string; data: { elements: unknown[]; version: number } }>(
        `/whiteboard/${sessionId}/snapshot`
      )
      .then((r) => r.data.data),

  saveWhiteboard: (sessionId: string, elements: unknown[]) =>
    api
      .post<{ message: string }>(`/whiteboard/${sessionId}/snapshot`, { elements })
      .then((r) => r.data),
};
