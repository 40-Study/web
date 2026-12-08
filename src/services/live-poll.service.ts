/**
 * Câu hỏi nhanh / kiểm tra mức hiểu bài trong buổi live (backend `internal/handler/live_poll_handler.go`).
 * Mọi route nằm dưới `/livestream/:id/polls`; quyền xét ở backend (chỉ người quản trị phiên tạo/đóng/công bố, chỉ học
 * viên của phiên bình chọn).
 */
import { api } from "@/lib/api-client";

type Envelope<T> = { data: T };

export type LivePollKind = "choice" | "understanding";
export type LivePollStatus = "open" | "closed";

export interface LivePollVoter {
  user_id: string;
  user_name: string;
  option_index: number;
}

export interface LivePollResults {
  /** Số phiếu theo từng lựa chọn (đủ độ dài `options`). */
  counts: number[];
  voter_count: number;
  /** Học viên đang trong phòng, làm mẫu số "đã trả lời / tổng". */
  eligible_count: number;
  correct_option?: number | null;
  /** Chỉ có ở `getResults` của người quản trị. */
  voters?: LivePollVoter[];
}

export interface LivePoll {
  id: string;
  session_id: string;
  question: string;
  options: string[];
  kind: LivePollKind;
  status: LivePollStatus;
  revealed: boolean;
  /** Học viên chỉ thấy `results` khi true (giáo viên đã công bố hoặc đóng câu hỏi). */
  results_visible: boolean;
  created_at: string;
  closed_at?: string | null;
  /** Lựa chọn của chính người gọi (chỉ từ REST). */
  my_option?: number | null;
  /** Không có = người xem chưa được xem số liệu. */
  results?: LivePollResults;
}

export interface CreateLivePollInput {
  kind: LivePollKind;
  question?: string;
  options?: string[];
  correct_option?: number | null;
}

const base = (sessionId: string) => `/livestream/${sessionId}/polls`;

export const livePollService = {
  list: (sessionId: string, signal?: AbortSignal) =>
    api.get<Envelope<LivePoll[] | null>>(base(sessionId), { signal }).then((r) => r.data.data ?? []),

  create: (sessionId: string, input: CreateLivePollInput) =>
    api.post<Envelope<LivePoll>>(base(sessionId), input).then((r) => r.data.data),

  vote: (sessionId: string, pollId: string, optionIndex: number) =>
    api.post<Envelope<LivePoll>>(`${base(sessionId)}/${pollId}/vote`, { option_index: optionIndex }).then((r) => r.data.data),

  close: (sessionId: string, pollId: string) =>
    api.post<Envelope<LivePoll>>(`${base(sessionId)}/${pollId}/close`).then((r) => r.data.data),

  reveal: (sessionId: string, pollId: string) =>
    api.post<Envelope<LivePoll>>(`${base(sessionId)}/${pollId}/reveal`).then((r) => r.data.data),

  /** `null` để bỏ đánh dấu đáp án đúng. */
  setCorrect: (sessionId: string, pollId: string, correctOption: number | null) =>
    api.post<Envelope<LivePoll>>(`${base(sessionId)}/${pollId}/correct`, { correct_option: correctOption }).then((r) => r.data.data),

  /** Người quản trị nhận thêm `results.voters` (ai chọn gì); học viên chỉ nhận số liệu gộp khi đã công bố/đóng. */
  getResults: (sessionId: string, pollId: string) =>
    api.get<Envelope<LivePoll>>(`${base(sessionId)}/${pollId}/results`).then((r) => r.data.data),
};
