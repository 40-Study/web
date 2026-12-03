/**
 * Đổi dữ liệu form "Thêm buổi học lẻ / buổi bù" thành body của `POST /classes/:classId/sessions`. Form trả giờ theo
 * trường LOCAL (= giờ tường VN đang hiển thị), nên ngày/giờ đọc trường local; buổi học lưu ngày + giờ trong ngày theo giờ VN.
 * Buổi học không có cột phòng/địa điểm riêng: địa điểm (nếu nhập) ghi vào ghi chú để không mất.
 */
import { format } from "date-fns";
import type { EventFormData } from "@/components/schedule/schedule-event-form-dialog";
import type { CreateClassSessionDTO } from "@/services/session.service";

export function oneOffClassSessionDto(
  data: Pick<EventFormData, "title" | "description" | "location" | "startTime" | "endTime">,
): CreateClassSessionDTO {
  const start = new Date(data.startTime);
  const end = new Date(data.endTime);
  const location = data.location.trim();
  const notes = [data.description.trim(), location && `Địa điểm: ${location}`].filter(Boolean).join("\n");
  return {
    date: format(start, "yyyy-MM-dd"),
    start_time: format(start, "HH:mm"),
    end_time: format(end, "HH:mm"),
    topic: data.title.trim() || undefined,
    notes: notes || undefined,
  };
}
