import { isManagerParticipant } from "./room-manager";

interface ScreenOwner {
  identity: string;
  attributes?: Record<string, string>;
}

/** Chỉ cần danh tính người chia sẻ để xếp thứ tự; `TrackReference` của LiveKit thoả cấu trúc này. */
export interface ScreenLike {
  participant: ScreenOwner;
}

/**
 * Thứ tự ưu tiên màn hình hiển thị: host trước, rồi người điều hành khác (đồng giảng viên, trợ giảng), rồi học sinh; cùng bậc
 * thì theo identity. Không dùng "mình trước" hay thứ tự track để mọi người xem cùng thấy một màn hình mặc định.
 */
export function sortScreens<T extends ScreenLike>(screens: readonly T[], hostId?: string | null): T[] {
  const rank = (s: T) => (hostId && s.participant.identity === hostId ? 0 : isManagerParticipant(s.participant, hostId) ? 1 : 2);
  return [...screens].sort((a, b) => rank(a) - rank(b) || a.participant.identity.localeCompare(b.participant.identity));
}

/**
 * Màn hình đang hiển thị trên sân khấu: lựa chọn của người xem nếu người đó vẫn đang chia sẻ, không thì mặc định theo thứ tự ưu
 * tiên. Trả `undefined` khi không ai chia sẻ.
 */
export function resolveStageScreen<T extends ScreenLike>(
  screens: readonly T[],
  hostId?: string | null,
  selectedIdentity?: string | null
): T | undefined {
  const sorted = sortScreens(screens, hostId);
  return sorted.find((s) => s.participant.identity === selectedIdentity) ?? sorted[0];
}
