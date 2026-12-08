/**
 * Tay giơ của chính học sinh sống sót qua việc tải lại trang: lưu cờ "đang giơ" và mốc giờ host đã phát (để giữ vị trí cũ
 * trong hàng) theo từng phòng ở sessionStorage. Chỉ là gợi ý để tự gửi lại khi host có mặt; host vẫn là nguồn sự thật
 * (hàng của host không có mình mà mình không bị gọi/hạ thì gửi lại, đúng logic sẵn có).
 */

const KEY_PREFIX = "hand-raise:";
/** Cùng giới hạn tuổi với acceptedRaisedAt: dài hơn mọi buổi học. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export interface PersistedHand {
  /** Mốc host đã phát cho tay này; null khi host chưa xác nhận (vừa bấm, chưa nhận hàng). */
  raisedAt: number | null;
}

interface Stored {
  raisedAt: number | null;
  savedAt: number;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // trình duyệt chặn lưu trữ
  }
}

export function saveRaisedHand(roomId: string, hand: PersistedHand | null, now = Date.now()): void {
  const store = storage();
  if (!store || !roomId) return;
  try {
    if (hand) store.setItem(KEY_PREFIX + roomId, JSON.stringify({ raisedAt: hand.raisedAt, savedAt: now } satisfies Stored));
    else store.removeItem(KEY_PREFIX + roomId);
  } catch {
    // Hết dung lượng hoặc bị chặn: bỏ qua, chỉ mất khả năng giữ tay qua lần tải lại.
  }
}

/** Đọc tay đang giơ của phòng này; null nếu không có, hỏng, hoặc đã quá cũ (khi đó cũng xoá). */
export function loadRaisedHand(roomId: string, now = Date.now()): PersistedHand | null {
  const store = storage();
  if (!store || !roomId) return null;
  try {
    const raw = store.getItem(KEY_PREFIX + roomId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    const fresh = typeof parsed.savedAt === "number" && parsed.savedAt <= now && now - parsed.savedAt <= MAX_AGE_MS;
    if (!fresh) {
      store.removeItem(KEY_PREFIX + roomId);
      return null;
    }
    const raisedAt = typeof parsed.raisedAt === "number" && Number.isFinite(parsed.raisedAt) && parsed.raisedAt <= now ? parsed.raisedAt : null;
    return { raisedAt };
  } catch {
    return null;
  }
}
