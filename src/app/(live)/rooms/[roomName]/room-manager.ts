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
