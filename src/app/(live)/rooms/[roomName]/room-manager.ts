/**
 * Người điều hành phòng: host, đồng giảng viên, trợ giảng. Backend ký thuộc tính `manager` vào token LiveKit của họ
 * (người dùng không tự đặt được), nên người khác trong phòng nhận ra đúng người có quyền khoá bảng, tắt mic... thay vì
 * chỉ coi `hostId` là người duy nhất. Đây là nhận diện để HIỂN THỊ/lọc ở client; quyền thật do backend kiểm.
 */
export const MANAGER_ATTRIBUTE = "manager";

interface ParticipantLike {
  identity: string;
  attributes?: Record<string, string>;
}

export function isManagerParticipant(participant: ParticipantLike | undefined, hostId?: string | null): boolean {
  if (!participant) return false;
  if (hostId && participant.identity === hostId) return true;
  return participant.attributes?.[MANAGER_ATTRIBUTE] === "true";
}

/**
 * Máy này có phải người DUY NHẤT gọi API thu hồi quyền chia sẻ khi học sinh báo dừng không. Gói `share_stopped` tới mọi người
 * điều hành nên cần chọn đúng một người: host nếu đang trong phòng, không thì người điều hành có identity nhỏ nhất (so chuỗi).
 * `participants` là danh sách trong phòng (gồm cả chính mình) kèm cờ `isManager`; bản thân người điều hành luôn được tính dù
 * danh sách chưa kịp cập nhật.
 */
export function shouldRevokeScreenShare(params: {
  selfId: string | null | undefined;
  selfIsManager: boolean;
  hostId: string | null | undefined;
  participants: { identity: string; isManager?: boolean }[];
}): boolean {
  const { selfId, selfIsManager, hostId, participants } = params;
  if (!selfId || !selfIsManager) return false;
  if (hostId && selfId === hostId) return true;
  if (hostId && participants.some((p) => p.identity === hostId)) return false;
  const managerIds = new Set(participants.filter((p) => p.isManager).map((p) => p.identity));
  managerIds.add(selfId);
  return [...managerIds].sort()[0] === selfId;
}
