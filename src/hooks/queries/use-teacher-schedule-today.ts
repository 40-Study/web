"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { classRoomIds } from "@/lib/class-session-room";
import { useVnNow } from "@/hooks/use-vn-now";
import { buildClassOccurrences, lookaheadRange, type ClassOccurrence } from "@/lib/teacher-class-occurrences";
import type { TimetableSourceFilter } from "@/types/class-schedule";

export const TODAY_TICK_MS = 30_000;

export interface TeacherScheduleToday {
  /** Giờ VN dạng "giờ tường" (cùng hệ giờ với lịch). */
  now: Date;
  classToday: ClassOccurrence[];
  liveToday: ScheduleEvent[];
  /** Buổi gần nhất sau hôm nay (lớp hoặc live), cho câu "Hôm nay bạn không có buổi dạy nào". */
  next?: { title: string; start: Date };
  /** Thời khoá biểu 14 ngày đang tải lần đầu / tải lỗi: không được kết luận "hôm nay không có buổi". */
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

/**
 * Dữ liệu khối "Hôm nay" của lịch giảng dạy, KHÔNG phụ thuộc tuần đang xem trên lịch (lật sang tuần khác thì khối vẫn
 * đúng): thời khoá biểu 14 ngày tới (cùng bộ lọc nguồn với lịch) + buổi live của giảng viên đã tải sẵn.
 */
export function useTeacherScheduleToday(allLiveEvents: ScheduleEvent[], source?: TimetableSourceFilter): TeacherScheduleToday {
  // "Bây giờ" chạy theo đồng hồ (30 giây) để nút live đổi đúng lúc ("còn N phút", "Phòng đã đóng") khi trang mở lâu.
  // Khoảng tải thời khoá biểu chỉ đổi khi sang ngày mới nên mỗi nhịp không tải lại.
  const { vnNow: now } = useVnNow(TODAY_TICK_MS);
  const dayKey = format(now, "yyyy-MM-dd");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tính lại khi sang ngày mới
  const range = useMemo(() => lookaheadRange(now), [dayKey]);
  const { data, isPending, isError, refetch } = useMyTimetableEntries(range, source);

  const derived = useMemo(() => {
    const todayKey = format(now, "yyyy-MM-dd");
    const occurrences = [...buildClassOccurrences(data?.entries ?? [], data?.cancelled ?? [], range).values()]
      .flat()
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    const dayOf = (d: Date) => format(d, "yyyy-MM-dd");
    // Phòng đã gắn vào một buổi lớp: buổi lớp đã có nút "Vào phòng", không thêm một dòng live trùng (theo cả 14 ngày
    // của khối này, không chỉ tuần đang xem).
    const attachedRooms = classRoomIds(data?.entries ?? []);
    const liveEvents = allLiveEvents.filter((e) => !attachedRooms.has(e.id));
    const classToday = occurrences.filter((o) => dayOf(o.start) === todayKey);
    const liveToday = liveEvents
      .filter((e) => dayOf(new Date(e.startTime)) === todayKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const laterClass = occurrences.find((o) => dayOf(o.start) > todayKey);
    const laterLive = liveEvents
      .filter((e) => e.status !== "completed" && dayOf(new Date(e.startTime)) > todayKey)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
    const candidates = [
      laterClass && { title: laterClass.className || "Lịch học của lớp", start: laterClass.start },
      laterLive && { title: laterLive.title, start: new Date(laterLive.startTime) },
    ].filter((c): c is { title: string; start: Date } => !!c);
    const next = candidates.sort((a, b) => a.start.getTime() - b.start.getTime())[0];

    return { now, classToday, liveToday, next };
  }, [data, allLiveEvents, range, now]);

  return { ...derived, isLoading: isPending, isError: isError && !data, refetch: () => void refetch() };
}
