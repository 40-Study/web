/**
 * Quay tên ngẫu nhiên trong phòng live: chọn danh sách ứng viên và tính góc dừng của bánh xe.
 *
 * Người trúng được chọn TRƯỚC, rồi bánh xe quay tới đúng ô của người đó — kim luôn chỉ đúng tên hiện ra. Trước đây tên
 * được bốc riêng bằng setInterval còn bánh xe quay một góc ngẫu nhiên khác nên kim lệch kết quả.
 */

export interface PickCandidate {
  identity: string;
  name: string;
}

export type RandomPickMode = 'room' | 'class';

/** Thời gian bánh xe quay, khớp với transition CSS trong RandomPickerModal. */
export const RANDOM_SPIN_MS = 6000;

/** Số vòng quay thêm trước khi dừng. */
export const RANDOM_SPIN_TURNS = 8;

/**
 * Ứng viên "Trong phòng": người đang ở phòng LiveKit, bỏ host và chính người đang quay (GV). Token LiveKit không mang vai
 * trò, nên khi đã có danh sách lớp thì chỉ giữ người có tên trong lớp — GV phụ, trợ giảng, khách đều bị loại.
 */
export function inRoomCandidates(
  participants: PickCandidate[],
  opts: { hostId?: string | null; selfId?: string | null; rosterIds?: ReadonlySet<string> | null },
): PickCandidate[] {
  const { hostId, selfId, rosterIds } = opts;
  return participants.filter((p) => {
    if (hostId && p.identity === hostId) return false;
    if (selfId && p.identity === selfId) return false;
    if (rosterIds && !rosterIds.has(p.identity)) return false;
    return true;
  });
}

/** Ứng viên "Cả lớp": học viên đang học (bỏ người đã nghỉ/đã hoàn thành lớp). */
export function classCandidates(
  students: { student_id: string; name: string; status?: string }[],
): PickCandidate[] {
  return students
    .filter((s) => !s.status || s.status === 'active')
    .map((s) => ({ identity: s.student_id, name: s.name }));
}

/** Bốc index trúng trong [0, total). */
export function pickIndex(total: number, rand: () => number = Math.random): number {
  if (total <= 0) return -1;
  return Math.min(total - 1, Math.floor(rand() * total));
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/**
 * Góc quay tuyệt đối để kim (ở đỉnh) chỉ vào ô `index`. Ô i chiếm cung [i·seg, (i+1)·seg] tính theo chiều kim đồng hồ từ
 * đỉnh; quay bánh xe R độ thì điểm ở góc a hiện ra ở a+R, nên cần (tâm ô + lệch + R) ≡ 0 (mod 360).
 *
 * @param jitter lệch trong ô, thuộc [-0.5, 0.5] (nhân với độ rộng ô) để dừng không phải lúc nào cũng ở giữa ô.
 */
export function stopRotation(
  current: number,
  index: number,
  total: number,
  turns: number = RANDOM_SPIN_TURNS,
  jitter = 0,
): number {
  if (total <= 0 || index < 0) return current;
  const seg = 360 / total;
  const j = Math.max(-0.4, Math.min(0.4, jitter));
  const target = (index + 0.5 + j) * seg;
  const delta = mod(-target - current, 360);
  return current + turns * 360 + delta;
}

/** Ô mà kim đang chỉ ở góc quay `rotation` (dùng cho kiểm thử). */
export function indexAtPointer(rotation: number, total: number): number {
  if (total <= 0) return -1;
  const seg = 360 / total;
  return Math.floor(mod(-rotation, 360) / seg) % total;
}
