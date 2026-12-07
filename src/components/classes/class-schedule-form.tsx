"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimeInput24h } from "@/components/ui/time-input-24h";
import { ScheduleField } from "@/components/classes/class-schedule-field";
import { OrgRoomField } from "@/components/classes/org-room-field";
import { useOrgRooms } from "@/hooks/queries/use-org-branches";
import { useActiveOrgRole } from "@/hooks/queries/use-org-permissions";
import { roomIdForName, scheduleRoomToSend } from "@/lib/schedule-room";
import { useCreateSchedule, useUpdateSchedule } from "@/hooks/queries/use-sessions";
import {
  WEEKDAY_OPTIONS,
  toDateOnly,
  toTimeOfDay,
  validateScheduleForm,
  type ScheduleFormValues,
} from "@/lib/class-schedule-validation";
import type { ClassSchedule, CreateClassScheduleDTO, UpdateClassScheduleDTO } from "@/services/session.service";

function initialValues(schedule: ClassSchedule | null): ScheduleFormValues {
  return {
    dayOfWeek: schedule ? String(schedule.day_of_week) : "",
    startTime: toTimeOfDay(schedule?.start_time),
    endTime: toTimeOfDay(schedule?.end_time),
    room: schedule?.room ?? "",
    effectiveFrom: toDateOnly(schedule?.effective_from),
    effectiveUntil: toDateOnly(schedule?.effective_until),
  };
}

/**
 * Tạo hoặc sửa một lịch học lặp hằng tuần (`schedule` null = tạo mới). Chỉ mount khi đang mở để mỗi lần mở
 * form bắt đầu từ giá trị của lịch được chọn. Lớp của tổ chức (`organizationId`) chọn phòng từ danh sách phòng của tổ chức như
 * các form lớp/buổi khác (lịch lưu tên phòng); lớp cá nhân vẫn nhập tay.
 */
export function ClassScheduleForm({
  classId,
  organizationId,
  schedule,
  onClose,
}: {
  classId: string;
  organizationId?: string;
  schedule: ClassSchedule | null;
  onClose: () => void;
}) {
  const [values, setValues] = useState(() => initialValues(schedule));
  // Sau lần bấm lưu đầu tiên, lỗi được tính lại theo giá trị hiện tại ở mỗi lần render nên tự biến mất khi đã hợp lệ.
  const [submitted, setSubmitted] = useState(false);
  const errors: ReturnType<typeof validateScheduleForm> = submitted ? validateScheduleForm(values) : {};
  const create = useCreateSchedule(classId);
  const update = useUpdateSchedule(classId);
  const pending = create.isPending || update.isPending;

  // Phòng của tổ chức: ô chọn cho id, lịch lưu tên. Chưa đụng tới ô thì giữ nguyên chuỗi phòng cũ của lịch.
  const activeOrg = useActiveOrgRole();
  const rooms = useOrgRooms(organizationId ?? "", {}, { enabled: !!organizationId && activeOrg.orgId === organizationId });
  const [pickedRoomId, setPickedRoomId] = useState<string | null>(null);
  const roomId = pickedRoomId ?? roomIdForName(rooms.data, schedule?.room);

  const setField = (field: keyof ScheduleFormValues, value: string) => setValues((prev) => ({ ...prev, [field]: value }));
  const set = (field: keyof ScheduleFormValues) => (e: { target: { value: string } }) => setField(field, e.target.value);

  const submit = () => {
    setSubmitted(true);
    if (Object.keys(validateScheduleForm(values)).length > 0) return;

    const common = {
      start_time: values.startTime,
      end_time: values.endTime,
      room: organizationId
        ? scheduleRoomToSend({ touched: pickedRoomId !== null, roomId, rooms: rooms.data, original: schedule?.room, editing: !!schedule })
        : values.room.trim() || undefined,
      effective_from: values.effectiveFrom,
      effective_until: values.effectiveUntil || undefined,
    };
    const options = { onSuccess: onClose };
    if (schedule) {
      // Backend nhận day_of_week khi sửa nhưng DTO ở session.service.ts chưa khai báo.
      const data: UpdateClassScheduleDTO & { day_of_week: number } = { ...common, day_of_week: Number(values.dayOfWeek) };
      update.mutate({ scheduleId: schedule.id, data }, options);
    } else {
      const data: CreateClassScheduleDTO = { ...common, day_of_week: Number(values.dayOfWeek) };
      create.mutate(data, options);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{schedule ? "Sửa lịch học hằng tuần" : "Thêm lịch học hằng tuần"}</DialogTitle>
          <DialogDescription>
            Lịch lặp lại mỗi tuần. Dùng &quot;Tạo buổi từ lịch tuần&quot; để tạo các buổi cụ thể từ lịch này.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <ScheduleField id="schedule-day" label="Thứ trong tuần" error={errors.dayOfWeek}>
            <Select value={values.dayOfWeek} onValueChange={(v) => setField("dayOfWeek", v)}>
              <SelectTrigger id="schedule-day">
                <SelectValue placeholder="Chọn thứ" />
              </SelectTrigger>
              <SelectContent>
                {WEEKDAY_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ScheduleField>
          <div className="grid grid-cols-2 gap-3">
            <ScheduleField id="schedule-start" label="Giờ bắt đầu" error={errors.startTime}>
              <TimeInput24h id="schedule-start" aria-invalid={Boolean(errors.startTime)} aria-describedby={errors.startTime ? "schedule-start-error" : undefined} value={values.startTime} onValueChange={(v) => setField("startTime", v)} />
            </ScheduleField>
            <ScheduleField id="schedule-end" label="Giờ kết thúc" error={errors.endTime}>
              <TimeInput24h id="schedule-end" aria-invalid={Boolean(errors.endTime)} aria-describedby={errors.endTime ? "schedule-end-error" : undefined} value={values.endTime} onValueChange={(v) => setField("endTime", v)} />
            </ScheduleField>
          </div>
          {organizationId ? (
            <OrgRoomField
              id="schedule-room"
              organizationId={organizationId}
              value={roomId}
              onChange={setPickedRoomId}
              emptyLabel="Không gắn phòng"
              hint="Chọn từ phòng của tổ chức; lịch ghi tên phòng. Phòng dùng để kiểm trùng phòng của các buổi đặt ở Sửa thông tin lớp."
              disabled={pending}
            />
          ) : (
            <ScheduleField id="schedule-room" label="Phòng học (không bắt buộc)">
              <Input id="schedule-room" value={values.room} onChange={set("room")} placeholder="VD: Phòng 301" />
            </ScheduleField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <ScheduleField id="schedule-from" label="Áp dụng từ ngày" error={errors.effectiveFrom}>
              <Input id="schedule-from" type="date" value={values.effectiveFrom} onChange={set("effectiveFrom")} />
            </ScheduleField>
            <ScheduleField id="schedule-until" label="Đến ngày (không bắt buộc)" error={errors.effectiveUntil}>
              <Input id="schedule-until" type="date" value={values.effectiveUntil} onChange={set("effectiveUntil")} />
            </ScheduleField>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>Huỷ</Button>
          <Button onClick={submit} disabled={pending}>
            {pending && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}
            {schedule ? "Lưu thay đổi" : "Thêm lịch"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
