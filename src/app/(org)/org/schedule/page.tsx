"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, DoorOpen, Users } from "lucide-react";
import { OptionSelect } from "@/components/common/option-select";
import { QueryState } from "@/components/common/query-state";
import { OrgPageDenied, OrgPageGate } from "@/components/org/org-page-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import { useOrgBranches, useOrgRooms, useOrgSchedule } from "@/hooks/queries/use-org-branches";
import { useOrgPageAccess } from "@/hooks/queries/use-org-permissions";
import { vnToday } from "@/lib/class-session-paging";
import { ApiError } from "@/lib/errors";
import type { OrgPermission } from "@/lib/org-permissions";
import { cn } from "@/lib/utils";
import type { OrgScheduleEntry } from "@/services/org-branch.service";
import { ScheduleConflictsPanel } from "./_components/schedule-conflicts-panel";
import {
  SESSION_STATUS_LABEL,
  describeScheduleLoadError,
  hasRoomConflict,
  hasTeacherConflict,
  roomText,
  teacherText,
  timeRange,
  ymdOf,
} from "./_lib/schedule-labels";
import {
  RANGE_PROBLEM_MESSAGE,
  addDays,
  currentWeek,
  dayHeading,
  isYmd,
  mondayOf,
  parseRange,
  rangeProblem,
  shiftRange,
  spanDays,
} from "./_lib/schedule-range";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

/** Đọc lịch tổng: cùng tập quyền với GET /organizations/:id/schedule (backend §3d). */
const READ_PERMS: readonly OrgPermission[] = ["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE", "ORG_SCHEDULE_MANAGE"];
const EMPTY_PARAMS = new URLSearchParams();
const TOGGLE_CLASS =
  "h-auto min-w-0 rounded-full border border-border px-3 py-1 font-normal text-muted-foreground hover:text-foreground data-[state=on]:border-primary-600 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-500/10 dark:data-[state=on]:text-primary-300";

/**
 * Lịch tổng của tổ chức đang chọn (GD1 W1d): mọi buổi học đã có của các lớp trong khoảng ngày (tối đa 62 ngày), lọc theo chi
 * nhánh / phòng / giảng viên trên URL (?from=&to=&branch_id=&room_id=&teacher_id=, như /org/leave-requests), đánh dấu trùng
 * phòng và trùng giảng viên kèm bảng trùng lịch. Lịch lặp tuần chưa sinh buổi không có mặt (backend chỉ đọc buổi đã có).
 */
export default function OrgSchedulePage() {
  const { access, role, perms } = useOrgPageAccess(READ_PERMS);
  // Tổ chức lúc mở trang: bộ lọc trên URL (link chia sẻ) thuộc về tổ chức này. Đổi sang tổ chức khác thì bộ lọc cũ không còn
  // nghĩa: ScheduleView bỏ qua chúng ngay từ lần dựng đầu (không gọi lịch với id chi nhánh/phòng của tổ chức cũ) và xoá URL.
  const [filtersOrgId] = useState(role.orgId);

  return (
    <OrgPageGate
      access={access}
      orgId={role.orgId}
      onRetry={perms.refetch}
      noOrgTitle="Hãy chọn tổ chức để xem lịch tổng"
      deniedTitle="Bạn không có quyền xem lịch tổng"
      deniedDescription="Trang này cần quyền xem lớp học hoặc xếp lịch trong tổ chức đang chọn."
    >
      {/* useSearchParams cần Suspense boundary khi Next prerender trang client. */}
      <Suspense fallback={<SectionSkeleton kind="table" label="Đang tải lịch tổng" />}>
        <ScheduleView
          key={role.orgId}
          orgId={role.orgId}
          discardUrlFilters={role.orgId !== filtersOrgId}
          onForbidden={perms.refetch}
        />
      </Suspense>
    </OrgPageGate>
  );
}

function ScheduleView({
  orgId,
  discardUrlFilters,
  onForbidden,
}: {
  orgId: string;
  /** URL còn bộ lọc của tổ chức trước: bỏ qua tới khi URL đã được xoá. */
  discardUrlFilters: boolean;
  onForbidden: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const urlParams = useSearchParams();
  const [ignoreUrl, setIgnoreUrl] = useState(discardUrlFilters);
  useEffect(() => {
    if (!discardUrlFilters) return;
    router.replace(pathname, { scroll: false });
    // Chỉ một lần khi dựng cho tổ chức mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // URL đã sạch (lệnh xoá đã tới) hoặc người dùng đã chọn bộ lọc mới: từ đây đọc URL như thường.
  if (ignoreUrl && urlParams.toString() === "") setIgnoreUrl(false);
  const searchParams = ignoreUrl ? EMPTY_PARAMS : urlParams;
  const [now] = useState(() => new Date());
  const { from, to } = parseRange(searchParams.get("from"), searchParams.get("to"), now);
  const branchId = searchParams.get("branch_id") ?? "";
  const roomId = searchParams.get("room_id") ?? "";
  const teacherId = searchParams.get("teacher_id") ?? "";

  // Query MỚI NHẤT đã ghi (hai thay đổi liên tiếp trước khi kịp render lại không ghi đè nhau), đồng bộ lại theo URL.
  const latestQuery = useRef(searchParams.toString());
  useEffect(() => {
    latestQuery.current = searchParams.toString();
  }, [searchParams]);
  const updateQuery = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(latestQuery.current);
    for (const [key, value] of Object.entries(patch)) {
      if (!value) next.delete(key);
      else next.set(key, value);
    }
    const qs = next.toString();
    latestQuery.current = qs;
    setIgnoreUrl(false);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const setRange = (range: { from: string; to: string }) => updateQuery(range);

  const problem = rangeProblem(from, to);
  const filter = { from, to, branch_id: branchId || undefined, room_id: roomId || undefined };
  const schedule = useOrgSchedule(orgId, { ...filter, teacher_id: teacherId || undefined }, { enabled: !problem });
  // Ô lọc giảng viên và tên buổi trùng: cùng khoảng/chi nhánh/phòng nhưng không lọc giảng viên. Không lọc giảng viên thì
  // trùng khoá với query trên nên không gọi thêm.
  const facet = useOrgSchedule(orgId, filter, { enabled: !problem });
  const branches = useOrgBranches(orgId);
  const rooms = useOrgRooms(orgId);

  const forbidden = schedule.error instanceof ApiError && schedule.error.status === 403;
  useEffect(() => {
    if (forbidden) onForbidden();
  }, [forbidden, onForbidden]);

  const entries = useMemo(() => schedule.data?.entries ?? [], [schedule.data]);
  const known = useMemo(() => {
    const map = new Map<string, OrgScheduleEntry>();
    for (const e of [...(facet.data?.entries ?? []), ...entries]) map.set(e.session_id, e);
    return map;
  }, [facet.data, entries]);
  const teacherNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of known.values()) for (const t of e.teachers) if (t.name && !map.has(t.id)) map.set(t.id, t.name);
    return map;
  }, [known]);
  const days = useMemo(() => {
    const byDay = new Map<string, OrgScheduleEntry[]>();
    const sorted = [...entries].sort((a, b) => `${ymdOf(a.date)}${a.start_time}`.localeCompare(`${ymdOf(b.date)}${b.start_time}`));
    for (const e of sorted) byDay.set(ymdOf(e.date), [...(byDay.get(ymdOf(e.date)) ?? []), e]);
    return [...byDay.entries()];
  }, [entries]);
  const visibleIds = useMemo(() => new Set(entries.map((e) => e.session_id)), [entries]);
  const conflicted = useMemo(() => days.flatMap(([, items]) => items.filter((e) => e.has_conflict)), [days]);

  const branchOptions = [
    { value: "", label: "Tất cả chi nhánh" },
    ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name })),
  ];
  const roomOptions = [
    { value: "", label: "Tất cả phòng" },
    ...(rooms.data ?? [])
      .filter((r) => !branchId || r.branch_id === branchId)
      .map((r) => ({ value: r.id, label: branchId ? r.name : `${r.branch_name} · ${r.name}` })),
  ];
  const teacherOptions = useMemo(() => {
    const seen = new Map(teacherNames);
    if (teacherId && !seen.has(teacherId)) seen.set(teacherId, "Giảng viên đang lọc");
    return [
      { value: "", label: "Tất cả giảng viên" },
      ...[...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], "vi")).map(([value, label]) => ({ value, label })),
    ];
  }, [teacherNames, teacherId]);

  if (forbidden) {
    return <OrgPageDenied title="Bạn không có quyền xem lịch tổng" description="Vai trò hiện tại không còn quyền này trong tổ chức đang chọn." />;
  }

  const span = spanDays(from, to);
  const today = vnToday(now);
  const filtered = !!branchId || !!roomId || !!teacherId;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading text-xl font-semibold">Lịch tổng</h2>
        <p className="text-sm text-muted-foreground">
          Buổi học đã xếp của mọi lớp trong tổ chức. Lịch lặp hằng tuần chưa tạo thành buổi sẽ chưa hiện ở đây.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chọn khoảng ngày">
        <Button type="button" variant="outline" size="sm" aria-label="Khoảng trước" onClick={() => setRange(shiftRange(from, to, -1))} disabled={!!problem}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setRange(span === 1 ? { from: today, to: today } : currentWeek(now))}>
          Hôm nay
        </Button>
        <Button type="button" variant="outline" size="sm" aria-label="Khoảng sau" onClick={() => setRange(shiftRange(from, to, 1))} disabled={!!problem}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Toggle
          pressed={span === 1}
          onPressedChange={() => {
            const day = from <= today && today <= to ? today : from;
            setRange({ from: day, to: day });
          }}
          className={TOGGLE_CLASS}
        >
          Ngày
        </Toggle>
        <Toggle
          pressed={span === 7 && mondayOf(from) === from}
          onPressedChange={() => {
            const monday = mondayOf(from <= today && today <= to ? today : from);
            setRange({ from: monday, to: addDays(monday, 6) });
          }}
          className={TOGGLE_CLASS}
        >
          Tuần
        </Toggle>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          type="date"
          label="Từ ngày"
          value={from}
          max={to}
          onChange={(e) => isYmd(e.target.value) && updateQuery({ from: e.target.value, to })}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "schedule-range-error" : undefined}
        />
        <Input
          type="date"
          label="Đến ngày"
          value={to}
          min={from}
          onChange={(e) => isYmd(e.target.value) && updateQuery({ from, to: e.target.value })}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "schedule-range-error" : undefined}
        />
        <div className="space-y-1.5">
          <Label htmlFor="schedule-branch-filter">Chi nhánh</Label>
          <OptionSelect
            id="schedule-branch-filter"
            value={branchId}
            disabled={branches.isLoading || rooms.isLoading}
            options={branchOptions}
            onValueChange={(next) => {
              const keepRoom = !!roomId && (rooms.data ?? []).some((r) => r.id === roomId && (!next || r.branch_id === next));
              updateQuery({ branch_id: next, room_id: keepRoom ? roomId : null });
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="schedule-room-filter">Phòng</Label>
          <OptionSelect
            id="schedule-room-filter"
            value={roomId}
            options={roomOptions}
            disabled={rooms.isLoading}
            onValueChange={(next) => updateQuery({ room_id: next })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="schedule-teacher-filter">Giảng viên</Label>
          <OptionSelect
            id="schedule-teacher-filter"
            aria-describedby="schedule-teacher-hint"
            value={teacherId}
            options={teacherOptions}
            onValueChange={(next) => updateQuery({ teacher_id: next })}
          />
          <p id="schedule-teacher-hint" className="text-xs text-muted-foreground">
            Gồm giảng viên có buổi trong khoảng ngày, chi nhánh, phòng đang lọc.
          </p>
        </div>
      </div>
      {problem && (
        <p id="schedule-range-error" role="alert" className="text-sm text-red-600 dark:text-red-400">
          {RANGE_PROBLEM_MESSAGE[problem]}
        </p>
      )}

      {!problem && (
        <QueryState
          hasData={schedule.data !== undefined}
          isLoading={schedule.isLoading}
          isError={schedule.isError}
          error={schedule.error ? new Error(describeScheduleLoadError(schedule.error)) : null}
          onRetry={() => schedule.refetch()}
          isEmpty={entries.length === 0}
          emptyTitle={filtered ? "Không có buổi học phù hợp" : "Không có buổi học nào trong khoảng này"}
          emptyDescription={filtered ? "Thử bỏ bớt bộ lọc chi nhánh, phòng hoặc giảng viên." : "Chọn khoảng ngày khác hoặc tạo buổi học ở trang lớp."}
        >
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {entries.length} buổi học
              {conflicted.length > 0 ? ` · ${conflicted.length} buổi trùng lịch` : " · không có trùng lịch"}
            </p>
            <ScheduleConflictsPanel conflicted={conflicted} known={known} teacherNames={teacherNames} visibleIds={visibleIds} />
            <div className={cn("overflow-hidden rounded-2xl border border-border bg-card", schedule.isFetching && "opacity-70")}>
              {days.map(([day, items]) => (
                <section key={day} aria-label={dayHeading(day)} className="border-b border-border last:border-b-0">
                  <h3 className="flex items-center gap-2 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground">
                    {dayHeading(day)}
                    {day === today && <Badge variant="level">Hôm nay</Badge>}
                  </h3>
                  <ul className="divide-y divide-border">
                    {items.map((e) => (
                      <ScheduleRow key={e.session_id} entry={e} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </QueryState>
      )}
    </div>
  );
}

function ScheduleRow({ entry }: { entry: OrgScheduleEntry }) {
  const roomClash = hasRoomConflict(entry);
  const teacherClash = hasTeacherConflict(entry);
  const status = SESSION_STATUS_LABEL[entry.status];
  return (
    <li id={`session-${entry.session_id}`} className="flex scroll-mt-24 flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3">
      <span className="w-24 shrink-0 text-sm font-medium tabular-nums text-foreground">{timeRange(entry)}</span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-sm text-foreground">
          <Link href={`/org/classes/${entry.class_id}`} className="font-medium hover:underline">
            {entry.class_name || "Lớp không tên"}
          </Link>
          <span className="text-muted-foreground">
            {" "}
            · Buổi {entry.session_number}
            {entry.topic ? ` · ${entry.topic}` : ""}
            {entry.course_name ? ` · ${entry.course_name}` : ""}
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <DoorOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only">Phòng: </span>
            {roomText(entry.room)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sr-only">Giảng viên: </span>
            {entry.teachers.length > 0 ? entry.teachers.map(teacherText).join(", ") : "Chưa có giảng viên"}
          </span>
          {status && <span>{status}</span>}
        </p>
      </div>
      {(roomClash || teacherClash || entry.teacher_absent) && (
        <span className="flex flex-wrap gap-1">
          {roomClash && <Badge variant="destructive">Trùng phòng</Badge>}
          {teacherClash && <Badge variant="warning">Trùng giảng viên</Badge>}
          {entry.teacher_absent && <Badge variant="warning">Giảng viên nghỉ, chưa có người dạy thay</Badge>}
        </span>
      )}
    </li>
  );
}
