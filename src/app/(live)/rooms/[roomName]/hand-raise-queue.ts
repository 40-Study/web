/**
 * Hàng chờ giơ tay: logic thuần. Giáo viên (host) là nguồn sự thật, giữ hàng và phát lại cho cả phòng; học sinh chỉ gửi
 * "giơ/hạ tay" và đọc vị trí của mình từ gói phát lại. Danh tính lấy từ LiveKit (không giả được), không từ tên tự khai.
 */

export interface HandRaiseEntry {
  identity: string;
  name: string;
  /** Giờ máy giáo viên nhận được yêu cầu: thứ tự trong hàng theo đúng mốc này. */
  raisedAt: number;
}

export type HandRaiseQueue = readonly HandRaiseEntry[];

/** Giơ tay: người đã có trong hàng giữ nguyên vị trí (không đẩy xuống cuối khi bấm lại hoặc gửi lại). */
export function raiseHand(queue: HandRaiseQueue, entry: HandRaiseEntry): HandRaiseQueue {
  if (queue.some((e) => e.identity === entry.identity)) return queue;
  return [...queue, entry].sort((a, b) => a.raisedAt - b.raisedAt);
}

export function lowerHand(queue: HandRaiseQueue, identity: string): HandRaiseQueue {
  return queue.some((e) => e.identity === identity) ? queue.filter((e) => e.identity !== identity) : queue;
}

export function clearQueue(queue: HandRaiseQueue): HandRaiseQueue {
  return queue.length === 0 ? queue : [];
}

/** Vị trí 1-based; null khi không có trong hàng. */
export function positionOf(queue: HandRaiseQueue, identity: string | null | undefined): number | null {
  if (!identity) return null;
  const index = queue.findIndex((e) => e.identity === identity);
  return index < 0 ? null : index + 1;
}

/** Mốc giơ tay cũ quá khoảng này thì không nhận (dài hơn mọi buổi học). */
const MAX_RAISED_AT_HINT_AGE_MS = 6 * 60 * 60 * 1000;

/**
 * Giờ dùng để xếp một yêu cầu giơ tay. Học sinh gửi lại tay đang giơ khi host tải lại trang kèm mốc `raisedAt` host cũ
 * đã phát, để hàng giữ đúng thứ tự cũ thay vì thứ tự gói gửi lại tới. Mốc trong tương lai, quá cũ hoặc sai kiểu thì
 * bỏ, dùng giờ nhận. Học sinh tự khai mốc sớm hơn chỉ chen được hàng giơ tay, không lấy được quyền gì khác.
 */
export function acceptedRaisedAt(hint: unknown, now: number): number {
  if (typeof hint !== "number" || !Number.isFinite(hint)) return now;
  return hint <= now && now - hint <= MAX_RAISED_AT_HINT_AGE_MS ? hint : now;
}

/** Bỏ người đã rời phòng. Danh sách rỗng bị bỏ qua: đó là lúc chưa có dữ liệu, không phải cả lớp vừa thoát. */
export function pruneAbsent(queue: HandRaiseQueue, present: ReadonlySet<string>): HandRaiseQueue {
  if (present.size === 0) return queue;
  return queue.some((e) => !present.has(e.identity)) ? queue.filter((e) => present.has(e.identity)) : queue;
}

/** Gói giáo viên phát cho cả phòng (topic whiteboard). `dismissed` là người vừa bị gọi/hạ tay để máy học sinh hạ theo. */
export interface HandQueueMessage {
  type: "hand_queue";
  queue: HandRaiseEntry[];
  dismissed: string[];
  /** Người vừa được giáo viên gọi phát biểu (nếu có). */
  called: string | null;
}

export function buildQueueMessage(queue: HandRaiseQueue, dismissed: string[] = [], called: string | null = null): HandQueueMessage {
  return { type: "hand_queue", queue: queue.map((e) => ({ ...e })), dismissed, called };
}

/** Đọc lại gói `hand_queue` nhận từ mạng; bỏ mục sai kiểu thay vì tin nguyên văn. */
export function parseQueueMessage(event: unknown): HandQueueMessage | null {
  if (!event || typeof event !== "object") return null;
  const data = event as Record<string, unknown>;
  if (data.type !== "hand_queue" || !Array.isArray(data.queue)) return null;
  const queue: HandRaiseEntry[] = [];
  for (const item of data.queue) {
    if (!item || typeof item !== "object") continue;
    const { identity, name, raisedAt } = item as Record<string, unknown>;
    if (typeof identity !== "string" || !identity || typeof raisedAt !== "number" || !Number.isFinite(raisedAt)) continue;
    queue.push({ identity, name: typeof name === "string" ? name : identity, raisedAt });
  }
  const dismissed = Array.isArray(data.dismissed) ? data.dismissed.filter((id): id is string => typeof id === "string") : [];
  return { type: "hand_queue", queue, dismissed, called: typeof data.called === "string" ? data.called : null };
}
