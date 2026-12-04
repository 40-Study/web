"use client";

import { useCallback, useMemo, useState } from "react";
import { CalendarCheck, Clock } from "lucide-react";
import { OrgScheduleConflictsPanel } from "@/components/org/org-schedule-conflicts-panel";
import { EMPTY_ORG_SCHEDULE_FILTER, OrgScheduleFilters, type OrgScheduleFilterValue } from "@/components/org/org-schedule-filters";
import ScheduleEventDetailDialog from "@/components/schedule/schedule-event-detail-dialog";
import { TeacherScheduleOverview } from "@/components/schedule/teacher-schedule-overview";
import WeekCalendarGrid, { type ScheduleEvent, type ScheduleStat } from "@/components/schedule/week-calendar-grid";
import { Button } from "@/components/ui/button";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgBranches } from "@/hooks/queries/use-org-branches";
import { useOrgSchedule, useOrgScheduleToday, useOrgTeachers } from "@/hooks/queries/use-org-schedule";
import { timetableEntriesToEvents, visibleDateRange } from "@/lib/teacher-schedule-events";
import { summarizeVisibleTeaching } from "@/app/(teacher)/teacher/schedule/schedule-stats";

const NOOP = () => {};

/**
 * Lịch tổng của tổ chức đang chọn (ORG-1.7): mọi buổi của mọi lớp trong tổ chức, lọc theo giảng viên / chi nhánh / phòng, kèm
 * cảnh báo giảng viên hoặc phòng bị xếp trùng giờ. Dùng lại khối "Hôm nay" (TeacherScheduleOverview) và lịch tuần của lịch giảng dạy.
 * Chỉ xem: sửa buổi ở trang quản lý lớp. Backend cho xem với ORG_CLASSES_VIEW / ORG_CLASSES_MANAGE / ORG_SCHEDULE_MANAGE.
 */
export default function OrgSchedulePage() {
  const orgId = useActiveOrgId();
  const [filter, setFilter] = useState<OrgScheduleFilterValue>(EMPTY_ORG_SCHEDULE_FILTER);
  const [range, setRange] = useState<{ from: string; to: string } | undefined>();
  const [detail, setDetail] = useState<ScheduleEvent | null>(null);

  const filters = useMemo(() => Object.fromEntries(Object.entries(filter).filter(([, v]) => v)), [filter]);
  const { data, isPending, isError, refetch } = useOrgSchedule(orgId, range && { ...range, ...filters });
  const today = useOrgScheduleToday(orgId, filters);
  const { data: teachers = [] } = useOrgTeachers(orgId);
  const { data: branches = [] } = useOrgBranches(orgId);

  const events = useMemo(() => timetableEntriesToEvents(data?.entries ?? [], { range }), [data, range]);
  const summary = useMemo(() => summarizeVisibleTeaching(events, range), [events, range]);
  const stats: ScheduleStat[] = [
    { key: "hours", label: "Giờ dạy trong khoảng đang xem", shortLabel: "Giờ dạy", value: `${summary.hours.toLocaleString("vi-VN")} giờ`, icon: <Clock className="h-5 w-5 text-primary-500" /> },
    { key: "sessions", label: "Số buổi trong khoảng đang xem", shortLabel: "Số buổi", value: `${summary.sessions} buổi`, icon: <CalendarCheck className="h-5 w-5 text-green-500" /> },
    { key: "conflicts", label: "Xung đột lịch", shortLabel: "Xung đột", value: `${data?.conflicts.length ?? 0}` },
  ];

  const handleRangeChange = useCallback((start: Date, end: Date) => {
    const next = visibleDateRange(start, end);
    // FullCalendar gọi datesSet cả khi render lại cùng khoảng: giữ nguyên tham chiếu để không gọi lại API.
    setRange((prev) => (prev && prev.from === next.from && prev.to === next.to ? prev : next));
  }, []);

  return (
    <div className="space-y-4">
      <h2 className="font-heading text-xl font-semibold">Lịch tổng</h2>
      <OrgScheduleFilters value={filter} onChange={setFilter} teachers={teachers} branches={branches} />
      <TeacherScheduleOverview
        today={today}
        stats={stats}
        onOpenLive={NOOP}
        calendarAnchor="#lich-tong"
        classLink={{ href: (classId) => `/org/classes/${classId}`, label: "Mở lớp" }}
        emptyTodayText="Hôm nay tổ chức không có buổi học nào."
      />
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          Chưa tải được lịch tổng.{" "}
          <Button variant="link" className="h-auto p-0 text-inherit underline" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </p>
      )}
      <OrgScheduleConflictsPanel conflicts={data?.conflicts ?? []} />
      <div id="lich-tong" className="scroll-mt-20">
        <WeekCalendarGrid
          events={events}
          heading="Lịch tổng của tổ chức"
          headingLevel="h2"
          eventMaxStack={2}
          agendaView
          loading={isPending && !isError}
          onEventClick={setDetail}
          onRangeChange={handleRangeChange}
        />
      </div>
      <ScheduleEventDetailDialog event={detail} open={!!detail} onOpenChange={(open) => !open && setDetail(null)} />
    </div>
  );
}
