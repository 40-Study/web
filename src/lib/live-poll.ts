/**
 * Câu hỏi nhanh trong buổi live: gói data của phòng, gộp trạng thái và tính số liệu hiển thị. Thuần (không React, không
 * LiveKit) để kiểm thử được.
 */
import type { LivePoll, LivePollResults } from "@/services/live-poll.service";

/** Topic LiveKit backend phát (poll_opened / poll_updated / poll_closed). */
export const LIVE_POLL_TOPIC = "live_poll";
const MAX_PACKET_BYTES = 16 * 1024;

export type LivePollEventType = "poll_opened" | "poll_updated" | "poll_closed";
const EVENTS: readonly string[] = ["poll_opened", "poll_updated", "poll_closed"];

export interface LivePollPacket {
  type: LivePollEventType;
  poll: LivePoll;
  /** Mốc phát của máy chủ (ms): bỏ gói cũ hơn gói đã áp dụng. */
  timestamp: number;
}

/**
 * Đọc gói `live_poll`. Chỉ nhận gói do máy chủ phát (LiveKit không gắn người gửi): người trong phòng không giả được câu
 * hỏi hay số liệu. Trả null nếu hỏng hoặc sai hình dạng.
 */
export function parseLivePollPacket(payload: Uint8Array, topic: string | undefined, senderIdentity: string | undefined): LivePollPacket | null {
  if (topic !== LIVE_POLL_TOPIC || senderIdentity || payload.byteLength === 0 || payload.byteLength > MAX_PACKET_BYTES) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(payload));
  } catch {
    return null;
  }
  const packet = raw as { type?: unknown; poll?: Partial<LivePoll>; timestamp?: unknown };
  const poll = packet?.poll;
  if (typeof packet?.type !== "string" || !EVENTS.includes(packet.type) || !poll) return null;
  const validOptions = Array.isArray(poll.options) && poll.options.length >= 2 && poll.options.every((o) => typeof o === "string");
  if (typeof poll.id !== "string" || typeof poll.question !== "string" || !validOptions) return null;
  if (poll.status !== "open" && poll.status !== "closed") return null;
  if (poll.results && !Array.isArray(poll.results.counts)) return null;
  return {
    type: packet.type as LivePollEventType,
    poll: poll as LivePoll,
    timestamp: typeof packet.timestamp === "number" ? packet.timestamp : 0,
  };
}

/**
 * Gộp một bản câu hỏi mới vào danh sách (thêm nếu chưa có). Giữ lựa chọn của chính mình (gói phát không mang), và không
 * cho bản cũ làm lùi trạng thái: đã đóng/đã công bố thì không quay lại mở/chưa công bố, và câu đã đóng không nhận lại số
 * liệu từ bản còn mở.
 */
export function mergePoll(list: readonly LivePoll[], incoming: LivePoll): LivePoll[] {
  const existing = list.find((p) => p.id === incoming.id);
  if (!existing) return [...list, incoming].sort(byCreatedAt);
  const closed = existing.status === "closed" || incoming.status === "closed";
  const revealed = existing.revealed || incoming.revealed;
  // Gói/phản hồi mở đến muộn (đọc trước lúc đóng) mang số liệu cũ: câu đã đóng thì giữ số liệu cuối đã có.
  const staleOpen = existing.status === "closed" && incoming.status !== "closed";
  const merged: LivePoll = {
    ...existing,
    ...incoming,
    status: closed ? "closed" : "open",
    revealed,
    results_visible: existing.results_visible || incoming.results_visible || closed || revealed,
    closed_at: incoming.closed_at ?? existing.closed_at,
    my_option: incoming.my_option ?? existing.my_option,
    results: staleOpen ? (existing.results ?? incoming.results) : (incoming.results ?? existing.results),
  };
  return list.map((p) => (p.id === incoming.id ? merged : p));
}

function byCreatedAt(a: LivePoll, b: LivePoll): number {
  return a.created_at.localeCompare(b.created_at);
}

export interface PollBar {
  label: string;
  count: number;
  /** 0..100, làm tròn; 0 khi chưa có phiếu nào. */
  percent: number;
  isCorrect: boolean;
}

/** Số phiếu từng lựa chọn kèm phần trăm theo tổng số người đã chọn. */
export function pollBars(options: readonly string[], results: LivePollResults | undefined): PollBar[] {
  const counts = options.map((_, i) => results?.counts?.[i] ?? 0);
  const total = counts.reduce((sum, n) => sum + n, 0);
  return options.map((label, i) => ({
    label,
    count: counts[i],
    percent: total > 0 ? Math.round((counts[i] / total) * 100) : 0,
    isCorrect: results?.correct_option === i,
  }));
}

/** Tỷ lệ chọn đúng (0..100) khi đã có đáp án đúng và ít nhất một phiếu; ngược lại null. */
export function correctRate(results: LivePollResults | undefined): number | null {
  const correct = results?.correct_option;
  if (correct === undefined || correct === null || !results || results.voter_count <= 0) return null;
  return Math.round(((results.counts[correct] ?? 0) / results.voter_count) * 100);
}
