"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import { useVnNow } from "@/hooks/use-vn-now";
import { buildClassOccurrences, lookaheadRange } from "@/lib/teacher-class-occurrences";
import { orgFacilityService, type OrgScheduleParams } from "@/services/org-facility.service";
import type { TeacherScheduleToday } from "@/hooks/queries/use-teacher-schedule-today";

export const orgScheduleKeys = {
  all: ["org-schedule"] as const,
  range: (orgId: string, params: OrgScheduleParams) => [...orgScheduleKeys.all, "range", orgId, params] as const,
  teachers: (orgId: string) => [...orgScheduleKeys.all, "teachers", orgId] as const,
};

/** Lịch tổng của tổ chức trong một khoảng ngày (đã lọc theo giảng viên / phòng / chi nhánh / lớp ở backend). */
export function useOrgSchedule(orgId: string, params: OrgScheduleParams | undefined) {
  return useQuery({
    queryKey: orgScheduleKeys.range(orgId, params ?? { from: "", to: "" }),
    queryFn: () => orgFacilityService.getSchedule(orgId, params as OrgScheduleParams),
    enabled: !!orgId && !!params,
    placeholderData: (prev) => prev,
  });
}

/** Giảng viên của tổ chức cho bộ lọc / ô chọn người dạy thay. Không tải được (thiếu quyền, lỗi mạng) thì danh sách rỗng. */
export function useOrgTeachers(orgId: string) {
  return useQuery({
    queryKey: orgScheduleKeys.teachers(orgId),
    queryFn: () => orgFacilityService.listTeachers(orgId),
    enabled: !!orgId,
    staleTime: 60_000,
  });
}

const TODAY_TICK_MS = 30_000;

/**
 * Khối "Hôm nay" của lịch tổng: 14 ngày tới của tổ chức (cùng bộ lọc với lịch) -> buổi hôm nay và buổi kế tiếp, cùng dạng với
 * `useTeacherScheduleToday` để dùng lại TeacherScheduleOverview. Không có buổi live riêng của giảng viên nên `liveToday` rỗng.
 */
export function useOrgScheduleToday(orgId: string, filters: Omit<OrgScheduleParams, "from" | "to">): TeacherScheduleToday {
  const { vnNow: now } = useVnNow(TODAY_TICK_MS);
  const dayKey = format(now, "yyyy-MM-dd");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tính lại khi sang ngày mới
  const range = useMemo(() => lookaheadRange(now), [dayKey]);
  const { data, isPending, isError, refetch } = useOrgSchedule(orgId, { ...range, ...filters });

  const derived = useMemo(() => {
    const occurrences = [...buildClassOccurrences(data?.entries ?? [], [], range).values()]
      .flat()
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    const classToday = occurrences.filter((o) => format(o.start, "yyyy-MM-dd") === dayKey);
    const later = occurrences.find((o) => format(o.start, "yyyy-MM-dd") > dayKey);
    return { classToday, next: later && { title: later.className || "Lịch học của lớp", start: later.start } };
  }, [data, range, dayKey]);

  return { now, ...derived, liveToday: [], isLoading: isPending, isError: isError && !data, refetch: () => void refetch() };
}
