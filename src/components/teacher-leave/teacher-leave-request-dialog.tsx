"use client";

import { useState } from "react";
import { toast } from "sonner";
import { OptionSelect } from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useClassTeachersById } from "@/hooks/queries/use-class-manage";
import { useCreateMyLeaveRequest } from "@/hooks/queries/use-my-leave-requests";
import { describeMyLeaveError, MY_LEAVE_REASON_MAX } from "@/lib/my-leave-labels";
import { useAuthStore } from "@/stores/auth.store";

/** Một buổi dạy có thể xin nghỉ: `label` là dòng mô tả hiện cho giảng viên (tên lớp, ngày, giờ). */
export interface LeaveSessionTarget {
  sessionId: string;
  classId: string;
  label: string;
}

interface TeacherLeaveRequestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Buổi đã chọn sẵn (mở từ lịch giảng dạy): không hiện ô chọn buổi. */
  target?: LeaveSessionTarget | null;
  /** Danh sách buổi để chọn khi không có `target` (mở từ trang "Đơn xin nghỉ"). */
  choices?: LeaveSessionTarget[];
}

const NO_SUBSTITUTE = "";

/**
 * "Xin nghỉ buổi này": lý do (bắt buộc) + người dạy thay đề xuất (tuỳ chọn, chọn trong số giảng viên khác của lớp). Người dạy
 * thay ngoài lớp do quản lý chọn lúc duyệt. Đang gửi thì không đóng được. Lỗi nghiệp vụ hiện ngay trong hộp.
 */
export function TeacherLeaveRequestDialog({ open, onOpenChange, target, choices = [] }: TeacherLeaveRequestDialogProps) {
  const create = useCreateMyLeaveRequest();
  const close = (next: boolean) => {
    if (!next && create.isPending) return;
    if (!next) create.reset();
    onOpenChange(next);
  };
  return (
    <Dialog open={open} onOpenChange={close}>
      {open && <LeaveForm target={target ?? null} choices={choices} create={create} onDone={() => close(false)} />}
    </Dialog>
  );
}

function LeaveForm({
  target,
  choices,
  create,
  onDone,
}: {
  target: LeaveSessionTarget | null;
  choices: LeaveSessionTarget[];
  create: ReturnType<typeof useCreateMyLeaveRequest>;
  onDone: () => void;
}) {
  const myId = useAuthStore((s) => s.user?.id);
  const [pickedId, setPickedId] = useState("");
  const [reason, setReason] = useState("");
  const [substituteId, setSubstituteId] = useState(NO_SUBSTITUTE);
  const session = target ?? choices.find((c) => c.sessionId === pickedId) ?? null;
  const teachers = useClassTeachersById(session?.classId ?? "");
  const colleagues = (teachers.data ?? []).filter((t) => t.teacher_id !== myId);
  const trimmed = reason.trim();
  const canSubmit = !!session && trimmed.length > 0 && trimmed.length <= MY_LEAVE_REASON_MAX && !create.isPending;

  const submit = () => {
    if (!session || !canSubmit) return;
    create.mutate(
      { session_id: session.sessionId, reason: trimmed, substitute_teacher_id: substituteId || undefined },
      {
        onSuccess: () => {
          toast.success("Đã gửi đơn xin nghỉ. Đơn đang chờ tổ chức duyệt.");
          onDone();
        },
      }
    );
  };

  return (
    <DialogContent className="max-w-md" onInteractOutside={(e) => create.isPending && e.preventDefault()}>
      <DialogTitle>Xin nghỉ buổi dạy</DialogTitle>
      <DialogDescription>
        {target ? target.label : "Chọn buổi sắp tới bạn muốn nghỉ, nhập lý do và (nếu có) đề xuất người dạy thay."}
      </DialogDescription>
      <div className="space-y-3">
        {!target && (
          <div className="space-y-1">
            <Label htmlFor="leave-session">Buổi dạy</Label>
            <OptionSelect
              id="leave-session"
              aria-label="Buổi dạy"
              value={pickedId}
              onValueChange={(v) => {
                setPickedId(v);
                setSubstituteId(NO_SUBSTITUTE);
              }}
              options={choices.map((c) => ({ value: c.sessionId, label: c.label }))}
              placeholder={choices.length ? "Chọn buổi dạy" : "Không có buổi sắp tới nào"}
              disabled={choices.length === 0}
            />
          </div>
        )}
        <Textarea
          label="Lý do xin nghỉ"
          value={reason}
          maxLength={MY_LEAVE_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: Việc gia đình đột xuất"
          disabled={create.isPending}
        />
        <div className="space-y-1">
          <Label htmlFor="leave-substitute">Người dạy thay đề xuất (tuỳ chọn)</Label>
          <OptionSelect
            id="leave-substitute"
            aria-label="Người dạy thay đề xuất"
            value={substituteId}
            onValueChange={setSubstituteId}
            options={[
              { value: NO_SUBSTITUTE, label: "Không đề xuất" },
              ...colleagues.map((t) => ({ value: t.teacher_id, label: t.name })),
            ]}
            disabled={!session || create.isPending}
          />
          <p className="text-xs text-muted-foreground">
            Chỉ liệt kê giảng viên khác của lớp. Nếu để trống, quản lý tổ chức sẽ chọn người dạy thay khi duyệt.
          </p>
        </div>
        {create.isError && (
          <p role="alert" className="text-sm text-destructive">
            {describeMyLeaveError(create.error, "Không gửi được đơn xin nghỉ. Vui lòng thử lại.")}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={create.isPending}>
          Đóng
        </Button>
        <Button onClick={submit} disabled={!canSubmit}>
          {create.isPending ? "Đang gửi…" : "Gửi đơn xin nghỉ"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
