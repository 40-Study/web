/**
 * Điểm danh chú ý (camera, bin 30 giây, quiz can thiệp) chỉ dành cho học sinh: người điều hành (host, trợ giảng) không
 * bị tính như học sinh, và quiz không bật lên đè lên bài tập đang làm trong lớp. Chưa biết host thì không bật (fail closed).
 */
export function showStudentAttention({
  hostId,
  isManager,
  hasActiveAssignment,
}: {
  hostId: string | null | undefined;
  isManager: boolean;
  hasActiveAssignment: boolean;
}): boolean {
  return !!hostId && !isManager && !hasActiveAssignment;
}
