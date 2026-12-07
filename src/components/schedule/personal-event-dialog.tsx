"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TimeInput24h } from "@/components/ui/time-input-24h";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import {
  useCreatePersonalEvent,
  useDeletePersonalEvent,
  useUpdatePersonalEvent,
} from "@/hooks/queries/use-personal-events";
import {
  emptyPersonalEventForm,
  hasLockedTimes,
  personalEventCreateDto,
  personalEventUpdateDto,
  personalEventToForm,
  validatePersonalEventForm,
  type PersonalEventFormValues,
} from "@/lib/personal-event-schedule";
import { isValidTime24h } from "@/lib/time-of-day-24h";
import type { PersonalEvent } from "@/services/personal-event.service";

const REMINDERS = [
  { value: "0", label: "Không nhắc" },
  { value: "5", label: "5 phút trước" },
  { value: "15", label: "15 phút trước" },
  { value: "30", label: "30 phút trước" },
  { value: "60", label: "1 giờ trước" },
] as const;

interface PersonalEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Có = xem / sửa / xoá việc này; vắng = thêm việc mới. */
  event?: PersonalEvent | null;
  defaultDate?: Date;
  defaultHour?: number;
  /** HH:mm: giờ kết thúc đã chọn (kéo trên lịch); vắng = một giờ sau giờ bắt đầu. */
  defaultEndTime?: string;
}

/** Hộp thoại việc riêng trên lịch: thêm, sửa, xoá qua `personalEventService` (backend chỉ cho chủ việc đó). */
export function PersonalEventDialog({ open, onOpenChange, event, defaultDate, defaultHour, defaultEndTime }: PersonalEventDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <PersonalEventForm
          key={event?.id ?? "new"}
          event={event ?? null}
          defaultDate={defaultDate ?? new Date()}
          defaultHour={defaultHour ?? 9}
          defaultEndTime={defaultEndTime}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function PersonalEventForm({
  event,
  defaultDate,
  defaultHour,
  defaultEndTime,
  onClose,
}: {
  event: PersonalEvent | null;
  defaultDate: Date;
  defaultHour: number;
  defaultEndTime?: string;
  onClose: () => void;
}) {
  const editing = !!event;
  const timesLocked = !!event && hasLockedTimes(event);
  const [values, setValues] = useState<PersonalEventFormValues>(() =>
    event ? personalEventToForm(event) : emptyPersonalEventForm(defaultDate, defaultHour, defaultEndTime)
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const create = useCreatePersonalEvent();
  const update = useUpdatePersonalEvent();
  const remove = useDeletePersonalEvent();
  const pending = create.isPending || update.isPending || remove.isPending;
  const set = <K extends keyof PersonalEventFormValues>(key: K, value: PersonalEventFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const problem =
      validatePersonalEventForm(values, timesLocked) ??
      (!timesLocked && (!isValidTime24h(values.start) || !isValidTime24h(values.end)) ? "Nhập giờ theo dạng HH:mm." : null);
    setError(problem);
    if (problem) return;
    if (event) update.mutate({ id: event.id, data: personalEventUpdateDto(values, timesLocked) }, { onSuccess: onClose });
    else create.mutate(personalEventCreateDto(values), { onSuccess: onClose });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{editing ? "Việc riêng" : "Thêm việc riêng"}</DialogTitle>
        <DialogDescription>
          {editing ? "Chỉ mình bạn thấy việc này. Sửa hoặc xoá tại đây." : "Việc này chỉ mình bạn thấy trên lịch."}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-2">
        <Label htmlFor="personal-event-title">Tiêu đề</Label>
        <Input id="personal-event-title" value={values.title} maxLength={255} autoFocus onChange={(e) => set("title", e.target.value)} />
      </div>

      <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
        <div className="space-y-2">
          <Label htmlFor="personal-event-date">Ngày</Label>
          <Input id="personal-event-date" type="date" value={values.date} disabled={timesLocked} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div className="w-24 space-y-2">
          <Label htmlFor="personal-event-start">Bắt đầu</Label>
          <TimeInput24h id="personal-event-start" value={values.start} disabled={timesLocked} onValueChange={(v) => set("start", v)} />
        </div>
        <div className="w-24 space-y-2">
          <Label htmlFor="personal-event-end">Kết thúc</Label>
          <TimeInput24h id="personal-event-end" value={values.end} disabled={timesLocked} onValueChange={(v) => set("end", v)} />
        </div>
      </div>
      {timesLocked && <p className="text-xs text-muted-foreground">Việc cả ngày hoặc nhiều ngày: chỉ sửa được nội dung, giờ giữ nguyên.</p>}

      <div className="space-y-2">
        <Label htmlFor="personal-event-location">Địa điểm (không bắt buộc)</Label>
        <Input id="personal-event-location" value={values.location} maxLength={255} onChange={(e) => set("location", e.target.value)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="personal-event-reminder">Nhắc trước</Label>
        <Select value={values.reminder} onValueChange={(v) => set("reminder", v)}>
          <SelectTrigger id="personal-event-reminder">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REMINDERS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="personal-event-note">Ghi chú</Label>
        <Textarea id="personal-event-note" rows={2} value={values.description} onChange={(e) => set("description", e.target.value)} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter className="sm:justify-between">
        {editing ? (
          <Button type="button" variant="destructiveGhost" disabled={pending} onClick={() => setConfirmingDelete(true)}>
            Xoá
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" isLoading={create.isPending || update.isPending} loadingText="Đang lưu…">
            {editing ? "Lưu" : "Thêm vào lịch"}
          </Button>
        </div>
      </DialogFooter>

      {event && (
        <ConfirmDialog
          open={confirmingDelete}
          onOpenChange={(next) => { if (!remove.isPending) setConfirmingDelete(next); }}
          title="Xoá việc này?"
          description={`"${event.title}" sẽ bị xoá khỏi lịch của bạn.`}
          confirmLabel="Xoá việc"
          cancelLabel="Giữ lại"
          destructive
          pending={remove.isPending}
          onConfirm={() => remove.mutate(event.id, { onSuccess: onClose, onSettled: () => setConfirmingDelete(false) })}
        />
      )}
    </form>
  );
}
