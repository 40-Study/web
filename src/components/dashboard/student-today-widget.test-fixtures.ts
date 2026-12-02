/** Dữ liệu mẫu dùng chung cho các test khối "Hôm nay" (buổi 19:00–21:00 VN ngày 02/12/2026). */
export type Src = { data: unknown; isPending?: boolean; isError?: boolean; refetch?: () => unknown };

export const session = (over: Record<string, unknown> = {}) => ({
  class_name: "Lớp ReactJS K12",
  class_id: "c1",
  day_of_week: 3,
  start_time: "19:00",
  end_time: "21:00",
  status: "scheduled",
  session_id: "s36",
  date: "2026-12-02",
  ...over,
});

export const assignment = (over: Record<string, unknown> = {}) => ({
  id: "a1",
  title: "Bài 1",
  is_published: true,
  start_time: "2026-11-25T00:00:00Z",
  end_time: "2026-12-02T15:04:00Z",
  allow_late_submission: false,
  max_late_days: 0,
  grace_period_minutes: 0,
  my_submission: null,
  ...over,
});

export const query = (src: Src) => ({ isPending: false, isError: false, refetch: () => Promise.resolve(), ...src });
