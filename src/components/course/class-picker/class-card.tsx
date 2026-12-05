"use client";

import { CalendarDays, Clock, GraduationCap, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import {
  formatClassDates,
  formatNextSession,
  formatScheduleLine,
  seatsLabel,
  teachersLabel,
} from "@/lib/class-selection";
import type { OpenClass } from "@/services/open-class.service";
import { Label } from "@/components/ui/label";

function SeatsBadge({ openClass, id }: { openClass: OpenClass; id?: string }) {
  const tone = openClass.is_full
    ? "bg-red-100 text-red-800"
    : openClass.seats_left === null
      ? "bg-muted text-foreground/85"
      : "bg-green-100 text-green-800";
  return (
    <Badge id={id} className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", tone)}>
      {seatsLabel(openClass)}
    </Badge>
  );
}

/** `nameId` / `seatsId`: chỉ có ở thẻ radio, để input lấy TÊN từ tên lớp và MÔ TẢ từ số chỗ (không đọc cả thẻ mỗi lần bấm mũi tên). */
function ClassCardBody({ openClass, nameId, seatsId }: { openClass: OpenClass; nameId?: string; seatsId?: string }) {
  const dates = formatClassDates(openClass);
  const teachers = teachersLabel(openClass);
  return (
    <div className="min-w-0 flex-1 space-y-2 text-sm text-muted-foreground">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-semibold text-foreground">
          <span id={nameId}>{openClass.name}</span>
          {openClass.organization_name && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">{openClass.organization_name}</span>
          )}
        </p>
        <div className="flex items-center gap-2">
          {openClass.is_member && (
            <Badge className="rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-medium text-primary-800">Lớp của bạn</Badge>
          )}
          <SeatsBadge openClass={openClass} id={seatsId} />
        </div>
      </div>
      {dates && (
        <p className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {dates}
        </p>
      )}
      {openClass.schedules.length > 0 && (
        <ul className="space-y-0.5">
          {openClass.schedules.map((schedule, index) => (
            <li key={index} className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {formatScheduleLine(schedule)}
            </li>
          ))}
        </ul>
      )}
      {openClass.next_session && (
        <p className="text-foreground/85">
          <span className="font-medium">Buổi gần nhất:</span> {formatNextSession(openClass.next_session)}
        </p>
      )}
      {teachers && (
        <p className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {teachers}
        </p>
      )}
      {openClass.max_students !== null && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Users className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {openClass.student_count}/{openClass.max_students} học viên
        </p>
      )}
    </div>
  );
}

interface ClassCardProps {
  openClass: OpenClass;
  /** false = thẻ chỉ để xem (đã ghi danh, phụ huynh). */
  selectable: boolean;
  /** Chỉ để tô khung thẻ; trạng thái chọn thật do `RadioGroup` bao ngoài giữ (thẻ phải nằm trong `RadioGroup`). */
  selected?: boolean;
}

/** Một lớp: radio thật (bàn phím + trình đọc màn hình dùng được) khi chọn được, thẻ tĩnh khi chỉ xem. */
export function ClassCard({ openClass, selectable, selected = false }: ClassCardProps) {
  if (!selectable) {
    return (
      <div
        className={cn(
          "rounded-xl border bg-card p-4",
          openClass.is_member ? "border-primary-500 ring-1 ring-primary-200" : "border-border"
        )}
      >
        <ClassCardBody openClass={openClass} />
      </div>
    );
  }

  const disabled = openClass.is_full;
  const nameId = `class-card-name-${openClass.id}`;
  const seatsId = `class-card-seats-${openClass.id}`;
  return (
    <Label
      className={cn(
        "flex items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/75",
        disabled ? "cursor-not-allowed border-border bg-muted/50" : "cursor-pointer bg-card hover:border-primary-300",
        selected && "border-primary-600 ring-2 ring-primary-200",
        !selected && !disabled && "border-border"
      )}
    >
      <RadioGroupItem
        value={openClass.id}
        disabled={disabled}
        aria-labelledby={nameId}
        aria-describedby={seatsId}
        className={cn(
          "mt-0.5 h-5 w-5 shrink-0 border-2 border-gray-400 shadow-none focus-visible:ring-0 data-[state=checked]:border-primary-600",
          disabled && "border-gray-300"
        )}
      />
      <ClassCardBody openClass={openClass} nameId={nameId} seatsId={seatsId} />
    </Label>
  );
}
