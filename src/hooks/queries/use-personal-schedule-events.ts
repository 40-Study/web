import { useMemo } from "react";
import { usePersonalEvents } from "@/hooks/queries/use-personal-events";
import { personalEventRange, personalEventToScheduleEvent } from "@/lib/personal-event-schedule";
import type { PersonalEvent } from "@/services/personal-event.service";

/** Việc riêng trong khoảng ngày đang xem, đã đổi sang sự kiện lịch; `byId` để mở đúng bản ghi khi bấm. */
export function usePersonalScheduleEvents(range: { from: string; to: string } | undefined) {
  const { start, end } = range ? personalEventRange(range) : { start: "", end: "" };
  const query = usePersonalEvents(start, end);
  const list = useMemo<PersonalEvent[]>(() => (Array.isArray(query.data) ? query.data : []), [query.data]);
  const events = useMemo(() => list.map((event) => personalEventToScheduleEvent(event)), [list]);
  const byId = useMemo(() => new Map<string, PersonalEvent>(list.map((e) => [e.id, e])), [list]);
  return { ...query, events, byId };
}
