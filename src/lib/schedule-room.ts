import type { OrgRoom } from "@/services/org-branch.service";

/**
 * Lịch tuần chỉ lưu TÊN phòng (chuỗi hiển thị), không có room_id: khi lớp thuộc tổ chức có phòng, ô chọn phòng cho giá trị là id
 * và tên phòng được ghi vào lịch. Tìm id phòng khớp tên đang lưu ("" khi lịch chưa có phòng hoặc tên không còn khớp phòng nào).
 */
export function roomIdForName(rooms: Pick<OrgRoom, "id" | "name">[] | undefined, name: string | null | undefined): string {
  const wanted = name?.trim().toLowerCase();
  if (!wanted) return "";
  return rooms?.find((r) => r.name.trim().toLowerCase() === wanted)?.id ?? "";
}

/**
 * Giá trị `room` gửi lên. Người dùng chưa đụng tới ô phòng thì giữ nguyên chuỗi cũ (kể cả khi nó không khớp phòng nào, vd. nhập tay
 * từ trước); đã chọn phòng thì ghi tên phòng; chọn "Không gắn phòng" thì trả "" khi sửa (xoá) hoặc undefined khi tạo mới.
 */
export function scheduleRoomToSend(opts: {
  touched: boolean;
  roomId: string;
  rooms: Pick<OrgRoom, "id" | "name">[] | undefined;
  original: string | null | undefined;
  editing: boolean;
}): string | undefined {
  if (!opts.touched) return opts.original?.trim() || undefined;
  const name = opts.rooms?.find((r) => r.id === opts.roomId)?.name;
  if (name) return name;
  return opts.editing ? "" : undefined;
}
