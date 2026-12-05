"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { classKeys } from "@/hooks/queries/use-classes";
import { classManageKeys } from "@/hooks/queries/use-class-manage";
import { classScheduleKeys } from "@/hooks/queries/use-class-schedule";
import { sessionKeys } from "@/hooks/queries/use-sessions";
import { openClassKeys } from "@/hooks/queries/open-class-keys";
import { orgBranchKeys } from "@/hooks/queries/org-branch-keys";
import { getErrorMessage } from "@/lib/error-messages";
import { describeRoomAssignError, roomBusyFromError, type RoomBusyInfo } from "@/lib/org-rooms";
import {
  buildClassInfoUpdate,
  classInfoInitialValues,
  classInfoServerFieldError,
  validateClassInfo,
  type ClassInfoErrors,
  type ClassInfoValues,
} from "@/lib/class-info-form";
import { classService, type Class, type UpdateClassDTO } from "@/services/class.service";
import { OrgRoomField, RoomBusyMessage } from "@/components/classes/org-room-field";

interface ClassInfoEditDialogProps {
  cls: Pick<Class, "id" | "name" | "description" | "max_students" | "start_date" | "end_date" | "student_count"> &
    Partial<Pick<Class, "organization_id" | "room_id">>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chỉ khu tổ chức bật: lớp của tổ chức có thêm ô phòng học. Khu giảng viên không hiện ô và không gọi API phòng. */
  allowRoom?: boolean;
}

/** Phần đổi phòng của PUT /classes/:id: chọn phòng mới gửi `room_id`, bỏ trống khi đang có phòng gửi `clear_room`. */
export function buildClassRoomUpdate(initialRoomId: string, roomId: string): Pick<UpdateClassDTO, "room_id" | "clear_room"> {
  if (roomId === initialRoomId) return {};
  return roomId ? { room_id: roomId } : { clear_room: true };
}

/**
 * "Sửa thông tin lớp": tên, mô tả, sĩ số tối đa, ngày bắt đầu/kết thúc qua PUT /classes/:classId. Chỉ gửi trường đã đổi;
 * lỗi hợp lệ hiện ngay dưới ô, lỗi backend hiện trong hộp (không đóng hộp để người dùng sửa tiếp). Lớp của tổ chức có thêm
 * ô phòng học mặc định (GD1 W1d): trùng phòng (409 ERR_ROOM_BUSY) báo ngay dưới ô kèm mã buổi trùng.
 */
export function ClassInfoEditDialog({ cls, open, onOpenChange, allowRoom = false }: ClassInfoEditDialogProps) {
  const qc = useQueryClient();
  // Lớp mới nhất cho lần mở kế tiếp. Nơi gọi có thể dựng object `cls` mới ở mỗi lần render (panel quản lý lớp đọc ~8 query);
  // nếu reset theo `cls` thì mỗi lần refetch sẽ xoá chữ người dùng đang gõ.
  const clsRef = useRef(cls);
  clsRef.current = cls;
  const [initial, setInitial] = useState<ClassInfoValues>(() => classInfoInitialValues(cls));
  const [values, setValues] = useState<ClassInfoValues>(initial);
  const [errors, setErrors] = useState<ClassInfoErrors>({});
  const [serverError, setServerError] = useState("");
  const [initialRoomId, setInitialRoomId] = useState(cls.room_id ?? "");
  const [roomId, setRoomId] = useState(initialRoomId);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [roomBusy, setRoomBusy] = useState<RoomBusyInfo | null>(null);
  const studentCount = cls.student_count ?? 0;
  const organizationId = allowRoom ? (cls.organization_id ?? "") : "";
  const roomPatch = organizationId ? buildClassRoomUpdate(initialRoomId, roomId) : {};

  // CHỈ khi hộp vừa mở (đóng -> mở): chụp thông tin hiện tại của lớp làm giá trị ban đầu, bỏ lỗi cũ.
  useEffect(() => {
    if (!open) return;
    const snapshot = classInfoInitialValues(clsRef.current);
    setInitial(snapshot);
    setValues(snapshot);
    setErrors({});
    setServerError("");
    const room = clsRef.current.room_id ?? "";
    setInitialRoomId(room);
    setRoomId(room);
    setRoomError(null);
    setRoomBusy(null);
  }, [open]);

  const save = useMutation({
    mutationFn: () => classService.updateByClassId(cls.id, { ...buildClassInfoUpdate(initial, values), ...roomPatch }),
    onSuccess: () => {
      // Chi tiết lớp (trang quản lý) + mọi danh sách lớp (thẻ lớp, trang khoá) hiện tên/sĩ số/ngày.
      qc.invalidateQueries({ queryKey: classManageKeys.all });
      qc.invalidateQueries({ queryKey: classKeys.all });
      // Tên lớp còn hiện ở lịch dạy / thời khoá biểu và (học viên) danh sách lớp đang mở của khoá.
      qc.invalidateQueries({ queryKey: classScheduleKeys.all });
      qc.invalidateQueries({ queryKey: sessionKeys.all });
      qc.invalidateQueries({ queryKey: openClassKeys.all });
      // Đổi phòng mặc định / tên lớp: lịch tổng của tổ chức hiện cả hai.
      qc.invalidateQueries({ queryKey: orgBranchKeys.scheduleAll() });
      toast.success("Đã cập nhật thông tin lớp");
      onOpenChange(false);
    },
    onError: (error) => {
      const roomMessage = describeRoomAssignError(error);
      if (roomMessage) {
        setRoomBusy(roomBusyFromError(error));
        setRoomError(roomMessage);
        return;
      }
      // 422 CLASS_CAPACITY_BELOW_ENROLLED / CLASS_INVALID_DATE_RANGE: báo ngay dưới ô sai (số học viên có thể vừa đổi).
      const fieldErrors = classInfoServerFieldError(error, studentCount);
      if (fieldErrors) setErrors(fieldErrors);
      else setServerError(getErrorMessage(error, "Không lưu được thông tin lớp. Vui lòng thử lại."));
    },
  });

  const set = (key: keyof ClassInfoValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerError("");
    setRoomError(null);
    setRoomBusy(null);
    const found = validateClassInfo(values, studentCount, initial);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (Object.keys(buildClassInfoUpdate(initial, values)).length === 0 && Object.keys(roomPatch).length === 0) {
      onOpenChange(false);
      return;
    }
    save.mutate();
  };

  const fieldError = (key: keyof ClassInfoValues) =>
    errors[key] ? (
      <p id={`class-info-${key}-error`} className="text-xs text-red-600 dark:text-red-400">
        {errors[key]}
      </p>
    ) : null;
  const describedBy = (key: keyof ClassInfoValues) => (errors[key] ? `class-info-${key}-error` : undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Sửa thông tin lớp</DialogTitle>
          <DialogDescription>Đổi tên, mô tả, sĩ số tối đa và thời gian của lớp.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="class-info-name">Tên lớp *</Label>
            <Input id="class-info-name" value={values.name} onChange={set("name")} aria-invalid={!!errors.name} aria-describedby={describedBy("name")} />
            {fieldError("name")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="class-info-description">Mô tả</Label>
            <Textarea id="class-info-description" rows={3} value={values.description} onChange={set("description")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="class-info-max">Sĩ số tối đa</Label>
            <Input
              id="class-info-max"
              type="number"
              inputMode="numeric"
              min={Math.max(1, studentCount)}
              value={values.maxStudents}
              onChange={set("maxStudents")}
              className="w-32"
              aria-invalid={!!errors.maxStudents}
              aria-describedby={describedBy("maxStudents") ?? "class-info-max-hint"}
            />
            {fieldError("maxStudents") ?? (
              <p id="class-info-max-hint" className="text-xs text-muted-foreground">
                Lớp đang có {studentCount} học viên.
              </p>
            )}
          </div>
          {/* 390px: hai ô ngày xếp dọc, từ sm đứng cạnh nhau. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="class-info-start">Ngày bắt đầu</Label>
              <Input
                id="class-info-start"
                type="date"
                value={values.startDate}
                onChange={set("startDate")}
                aria-invalid={!!errors.startDate}
                aria-describedby={describedBy("startDate")}
              />
              {fieldError("startDate")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="class-info-end">Ngày kết thúc</Label>
              <Input
                id="class-info-end"
                type="date"
                value={values.endDate}
                onChange={set("endDate")}
                aria-invalid={!!errors.endDate}
                aria-describedby={describedBy("endDate")}
              />
              {fieldError("endDate")}
            </div>
          </div>
          {organizationId && (
            <>
              <OrgRoomField
                id="class-info-room"
                organizationId={organizationId}
                value={roomId}
                onChange={(next) => {
                  setRoomId(next);
                  setRoomError(null);
                  setRoomBusy(null);
                }}
                emptyLabel="Không gắn phòng"
                hint="Phòng mặc định của các buổi học; buổi có phòng riêng không bị đổi. Bỏ trống để gỡ phòng."
                error={roomBusy ? null : roomError}
                externalErrorId={roomBusy ? "class-info-room-busy" : undefined}
              />
              {roomBusy && <RoomBusyMessage id="class-info-room-busy" organizationId={organizationId} info={roomBusy} />}
            </>
          )}
          {serverError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {serverError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" isLoading={save.isPending} disabled={save.isPending}>
              Lưu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
