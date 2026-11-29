/**
 * Đường tới trang xem lại bản ghi của một buổi live (`/rooms/:id/recordings`, contract C3).
 *
 * Chỉ trả link cho buổi ĐÃ KẾT THÚC: buổi đang live thì vào phòng (panel "Bản ghi" ở trong phòng), buổi chưa diễn ra /
 * đã huỷ thì không có gì để xem. Danh sách phiên không cho biết phiên có bản ghi hay không (chỉ GET /livestream/:id có
 * `active_recording`), nên trang đích tự báo "chưa có bản ghi" khi trống thay vì đoán ở đây.
 */
export function liveRecordingsHref(session: { id: string; status: string }): string | undefined {
  return session.status === "ended" ? `/rooms/${encodeURIComponent(session.id)}/recordings` : undefined;
}
