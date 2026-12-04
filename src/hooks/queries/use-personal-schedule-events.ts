import { useCallback, useMemo } from "react";
import { usePersonalEvents } from "@/hooks/queries/use-personal-events";
import type { ScheduleEvent } from "@/components/schedule/week-calendar-grid";
import { personalEventIdOf, personalEventRange, personalEventToScheduleEvents } from "@/lib/personal-event-schedule";
import type { PersonalEvent } from "@/services/personal-event.service";

/** Việc riêng trong khoảng ngày đang xem, đã đổi sang sự kiện lịch; `byId` để mở đúng bản ghi khi bấm. */
export function usePersonalScheduleEvents(range: { from: string; to: string } | undefined) {
  const { start, end } = range ? personalEventRange(range) : { start: "", end: "" };
  const query = usePersonalEvents(start, end);
  const list = useMemo<PersonalEvent[]>(() => (Array.isArray(query.data) ? query.data : []), [query.data]);
  const events = useMemo(() => list.flatMap((event) => personalEventToScheduleEvents(event, new Date(), range)), [list, range]);
  const byId = useMemo(() => new Map<string, PersonalEvent>(list.map((e) => [e.id, e])), [list]);
  /** Bản ghi gốc của một khối trên lịch (kể cả khối ngày thứ hai trở đi của việc nhiều ngày). */
  const find = useCallback((event: ScheduleEvent) => byId.get(personalEventIdOf(event.id)), [byId]);
  return { ...query, events, byId, find };
}
