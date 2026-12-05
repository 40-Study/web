/** Một ô trên bánh xe quay ngẫu nhiên: identity là user id (cũng là identity trong LiveKit). */
export interface PickerPerson {
  identity: string;
  name: string;
  /** Người điều hành phòng (đồng giảng viên, trợ giảng) theo thuộc tính `manager` của token LiveKit: không bao giờ trúng. */
  isManager?: boolean;
}

/** "room": học sinh đang trong phòng live. "class": cả danh sách lớp của buổi học. */
export type PickerMode = "room" | "class";

/** Trạng thái tải danh sách học sinh của lớp (chỉ host cần). */
export type RosterStatus = "idle" | "loading" | "ready" | "error" | "unavailable";

/** Thời gian bánh xe quay (khớp transition CSS trong modal). */
export const SPIN_DURATION_MS = 6000;

/**
 * Danh sách người có thể trúng. Chỉ tính học sinh:
 *  - "class": toàn bộ học sinh của lớp (roster).
 *  - "room": người đang trong phòng, bỏ host và mọi người điều hành (thuộc tính `manager`). Có roster thì còn chỉ giữ người
 *    thuộc lớp, nên quản trị viên vào xem cũng không trúng; chưa có roster (chưa tải xong/lỗi/buổi không gắn lớp) thì vẫn bỏ
 *    host và đồng giảng viên nhờ thuộc tính `manager`, không phụ thuộc việc tải danh sách lớp.
 */
export function buildCandidates(input: {
  mode: PickerMode;
  participants: PickerPerson[];
  hostId?: string | null;
  roster: PickerPerson[] | null;
}): PickerPerson[] {
  const { mode, participants, hostId, roster } = input;
  if (mode === "class") return roster ?? [];
  const students = participants.filter((p) => !p.isManager && (!hostId || p.identity !== hostId));
  if (!roster) return students;
  const studentIds = new Set(roster.map((s) => s.identity));
  return students.filter((p) => studentIds.has(p.identity));
}

export function pickWinnerIndex(count: number, random: () => number = Math.random): number {
  if (count <= 0) return -1;
  return Math.min(count - 1, Math.floor(random() * count));
}

/**
 * Góc quay cuối cùng để kim (ở đỉnh, góc 0) chỉ vào ô `winnerIndex`. Ô i chiếm [i*seg, (i+1)*seg] tính theo chiều kim đồng
 * hồ từ đỉnh; quay bánh xe R độ thì điểm dưới kim là (360 - R) mod 360, nên cần R ≡ -(tâm ô) (mod 360). `jitter` trong
 * [-0.4, 0.4] lệch khỏi tâm ô theo tỉ lệ độ rộng ô nhưng vẫn nằm gọn trong ô. Luôn quay thêm `fullSpins` vòng theo chiều tiến.
 */
export function computeWheelRotation(input: {
  currentRotation: number;
  winnerIndex: number;
  total: number;
  fullSpins: number;
  jitter?: number;
}): number {
  const { currentRotation, winnerIndex, total, fullSpins, jitter = 0 } = input;
  const segment = 360 / total;
  const center = (winnerIndex + 0.5 + jitter) * segment;
  const target = (((360 - center) % 360) + 360) % 360;
  const current = ((currentRotation % 360) + 360) % 360;
  const delta = (target - current + 360) % 360;
  return currentRotation + Math.round(fullSpins) * 360 + delta;
}

/** Dòng giải thích khi bánh xe trống (null nếu có người để quay). */
export function pickerEmptyMessage(mode: PickerMode, rosterStatus: RosterStatus, count: number): string | null {
  if (count > 0) return null;
  if (mode === "room") return "Chưa có học sinh nào trong phòng.";
  if (rosterStatus === "loading" || rosterStatus === "idle") return "Đang tải danh sách lớp...";
  if (rosterStatus === "error") return "Không tải được danh sách lớp.";
  if (rosterStatus === "unavailable") return "Buổi học chưa gắn với lớp nào.";
  return "Lớp chưa có học sinh nào.";
}
