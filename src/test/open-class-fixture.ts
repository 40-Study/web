import type { OpenClass } from "@/services/open-class.service";

/** Lớp mẫu cho test chọn lớp; ghi đè từng trường theo nhu cầu. */
export const makeOpenClass = (over: Partial<OpenClass> = {}): OpenClass => ({
  id: "k1",
  name: "Lớp tối thứ 2",
  description: null,
  start_date: "2026-12-01",
  end_date: "2027-03-01",
  max_students: 30,
  student_count: 12,
  seats_left: 18,
  is_full: false,
  organization_name: null,
  teachers: [{ id: "t1", full_name: "Cô Lan" }],
  schedules: [{ day_of_week: 1, start_time: "19:00", end_time: "21:00", room: "A1" }],
  next_session: { date: "2026-12-02", start_time: "19:00", end_time: "21:00" },
  is_member: false,
  ...over,
});
