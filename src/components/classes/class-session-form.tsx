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
import { TimeInput24h } from "@/components/ui/time-input-24h";
import { ScheduleField } from "@/components/classes/class-schedule-field";
import { useCreateSession } from "@/hooks/queries/use-sessions";
import { validateSessionForm, type SessionFormValues } from "@/lib/class-schedule-validation";
import { describeRoomAssignError, roomBusyFromError } from "@/lib/org-rooms";
import { OrgRoomField, RoomBusyMessage } from "@/components/classes/org-room-field";

const EMPTY: SessionFormValues = { date: "", startTime: "", endTime: "", topic: "" };

/**
 * Tạo một buổi học lẻ (không thuộc lịch lặp), vd. buổi học bù. Chỉ mount khi đang mở. Lớp của tổ chức (`organizationId`)
 * có thêm ô phòng riêng của buổi (GD1 W1d); để trống = dùng phòng của lớp. Lỗi phòng hiện trong form, không bật toast.
 */
export function ClassSessionForm({ classId, organizationId, onClose }: { classId: string; organizationId?: string; onClose: () => void }) {
  const [values, setValues] = useState(EMPTY);
  // Sau lần bấm lưu đầu tiên, lỗi được tính lại theo giá trị hiện tại ở mỗi lần render nên tự biến mất khi đã hợp lệ.
  const [submitted, setSubmitted] = useState(false);
  const errors: ReturnType<typeof validateSessionForm> = submitted ? validateSessionForm(values) : {};
  const [roomId, setRoomId] = useState("");
  const create = useCreateSession(classId, { inlineError: (err) => !!organizationId && describeRoomAssignError(err) !== null });
  const roomError = organizationId ? describeRoomAssignError(create.error) : null;
  const roomBusy = organizationId ? roomBusyFromError(create.error) : null;

  const setField = (field: keyof SessionFormValues, value: string) => setValues((prev) => ({ ...prev, [field]: value }));
  const set = (field: keyof SessionFormValues) => (e: { target: { value: string } }) => setField(field, e.target.value);

  const submit = () => {
    setSubmitted(true);
    if (Object.keys(validateSessionForm(values)).length > 0) return;
    create.mutate(
      {
        date: values.date,
        start_time: values.startTime,
        end_time: values.endTime,
        topic: values.topic.trim() || undefined,
        room_id: organizationId && roomId ? roomId : undefined,
      },
      { onSuccess: onClose }
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Thêm buổi học lẻ</DialogTitle>
          <DialogDescription>Một buổi học riêng, không lặp lại theo lịch tuần (vd. học bù).</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <ScheduleField id="session-date" label="Ngày học" error={errors.date}>
            <Input id="session-date" type="date" value={values.date} onChange={set("date")} />
          </ScheduleField>
          <div className="grid grid-cols-2 gap-3">
            <ScheduleField id="session-start" label="Giờ bắt đầu" error={errors.startTime}>
              <TimeInput24h id="session-start" aria-invalid={Boolean(errors.startTime)} aria-describedby={errors.startTime ? "session-start-error" : undefined} value={values.startTime} onValueChange={(v) => setField("startTime", v)} />
            </ScheduleField>
            <ScheduleField id="session-end" label="Giờ kết thúc" error={errors.endTime}>
              <TimeInput24h id="session-end" aria-invalid={Boolean(errors.endTime)} aria-describedby={errors.endTime ? "session-end-error" : undefined} value={values.endTime} onValueChange={(v) => setField("endTime", v)} />
            </ScheduleField>
          </div>
          <ScheduleField id="session-topic" label="Chủ đề (không bắt buộc)">
            <Input id="session-topic" value={values.topic} onChange={set("topic")} placeholder="VD: Ôn tập chương 2" />
          </ScheduleField>
          {organizationId && (
            <>
              <OrgRoomField
                id="session-room"
                organizationId={organizationId}
                value={roomId}
                onChange={(next) => {
                  setRoomId(next);
                  create.reset();
                }}
                emptyLabel="Dùng phòng của lớp"
                hint="Để trống thì buổi dùng phòng mặc định của lớp (nếu có)."
                error={roomBusy ? null : roomError}
                externalErrorId={roomBusy ? "session-room-busy" : undefined}
              />
              {roomBusy && <RoomBusyMessage id="session-room-busy" organizationId={organizationId} info={roomBusy} date={values.date} />}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={create.isPending}>Huỷ</Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}
            Thêm buổi học
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
