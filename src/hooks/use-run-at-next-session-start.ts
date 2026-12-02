import { useEffect, useMemo, useRef, useState } from "react";
import { vnSessionInstant } from "@/lib/vn-datetime";

/** setTimeout lưu độ trễ ở int32: lớn hơn thì chạy NGAY, nên không hẹn giờ cho mốc quá xa. */
const MAX_TIMER_MS = 2_147_483_647;
/** Chờ thêm chút sau mốc bắt đầu để đồng hồ backend chắc chắn đã qua mốc khi ta hỏi lại. */
const START_GRACE_MS = 1_000;

interface TimedSession {
  date: string;
  start_time?: string;
  status?: string;
}

/**
 * Gọi `onStart` MỘT lần khi tới giờ bắt đầu của buổi sắp tới gần nhất (buổi huỷ bỏ qua), rồi hẹn tiếp mốc kế. Chỉ một timer
 * hiện hữu tại mọi lúc, không polling: trang mở sẵn từ trước giờ học thì trạng thái buổi (Đã lên lịch -> Đang diễn ra) và
 * điểm danh được làm mới đúng lúc thay vì đứng yên tới khi tải lại.
 */
export function useRunAtNextSessionStart(sessions: readonly TimedSession[], onStart: () => void) {
  const [tick, setTick] = useState(0);
  const onStartRef = useRef(onStart);
  useEffect(() => {
    onStartRef.current = onStart;
  });

  // `tick` buộc tính lại mốc kế sau khi một mốc đã qua, dù danh sách buổi chưa kịp đổi tham chiếu.
  const nextStart = useMemo(() => {
    const now = Date.now();
    let next: number | null = null;
    for (const s of sessions) {
      if (s.status === "cancelled") continue;
      const at = vnSessionInstant(s.date, s.start_time);
      if (at !== null && at > now && (next === null || at < next)) next = at;
    }
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, tick]);

  useEffect(() => {
    if (nextStart === null) return;
    const delay = nextStart - Date.now() + START_GRACE_MS;
    if (delay > MAX_TIMER_MS) return;
    const timer = setTimeout(() => {
      onStartRef.current();
      setTick((t) => t + 1);
    }, Math.max(delay, 0));
    return () => clearTimeout(timer);
  }, [nextStart]);
}
