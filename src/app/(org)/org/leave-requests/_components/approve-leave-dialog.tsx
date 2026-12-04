"use client";

import { useEffect, useState } from "react";
import { OptionSelect } from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REJECT_REASON_MAX_LEN } from "@/components/admin/review-dialogs";
import { useApproveLeave, useLeaveSubstituteCandidates } from "@/hooks/queries/use-org-leave-requests";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import type { TeacherLeaveRequest } from "@/services/org-leave-review.service";
import { describeLeaveError, isLeaveErrorCode, teacherDisplayName } from "../_lib/leave-labels";

/** Giá trị của ô chọn: giữ người giảng viên đề xuất (hoặc không ai nếu đơn không đề xuất). */
const KEEP_PROPOSED = "";

interface ApproveLeaveDialogProps {
  request: TeacherLeaveRequest | null;
  onClose: () => void;
  onApproved: () => void;
}

/**
 * Duyệt đơn nghỉ: chọn (hoặc đổi) người dạy thay trong số giảng viên của tổ chức, ghi chú tuỳ chọn. Người đang có buổi trùng
 * giờ được đánh dấu và không chọn được; backend vẫn kiểm lại lúc duyệt (409 ERR_SUBSTITUTE_BUSY hiện ngay trong dialog).
 * Dialog chỉ mount khi mở nên mỗi đơn bắt đầu từ trạng thái trống.
 */
export function ApproveLeaveDialog({ request, onClose, onApproved }: ApproveLeaveDialogProps) {
  return (
    <Dialog open={!!request} onOpenChange={(next) => !next && onClose()}>
      {request && <ApproveLeaveBody request={request} onClose={onClose} onApproved={onApproved} />}
    </Dialog>
  );
}

function ApproveLeaveBody({ request, onClose, onApproved }: { request: TeacherLeaveRequest; onClose: () => void; onApproved: () => void }) {
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [substitute, setSubstitute] = useState(KEEP_PROPOSED);
  const [chosenLabel, setChosenLabel] = useState("");
  const [note, setNote] = useState("");
  const approve = useApproveLeave();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(keyword.trim()), 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const candidates = useLeaveSubstituteCandidates(request.id, debounced);
  const items = (candidates.data ?? []).filter((c) => c.id !== request.substitute_teacher_id);
  const proposedName = request.substitute_teacher_name;
  // Người đã chọn vẫn nằm trong ô chọn khi đổi từ khoá làm họ rơi khỏi kết quả tìm.
  const keepChosen = substitute !== KEEP_PROPOSED && !items.some((c) => c.id === substitute);
  const options = [
    {
      value: KEEP_PROPOSED,
      label: proposedName ? `Giữ người giảng viên đề xuất: ${proposedName}` : "Không cần người dạy thay",
    },
    ...(keepChosen ? [{ value: substitute, label: chosenLabel }] : []),
    ...items.map((c) => ({
      value: c.id,
      label: c.busy ? `${teacherDisplayName(c)} (trùng lịch dạy)` : teacherDisplayName(c),
      disabled: c.busy,
    })),
  ];
  const busyError = approve.error && isLeaveErrorCode(approve.error, "ERR_SUBSTITUTE_BUSY");

  const submit = () => {
    approve.mutate(
      { requestId: request.id, input: { substitute_teacher_id: substitute || undefined, note: note.trim() || undefined } },
      { onSuccess: onApproved }
    );
  };

  return (
    <DialogContent data-testid="approve-leave-dialog">
      <DialogTitle>Duyệt đơn xin nghỉ</DialogTitle>
      <DialogDescription>
        {request.teacher_name || "Giảng viên"} nghỉ buổi {request.session_number} lớp {request.class_name}, ngày{" "}
        {formatVnDateOnly(request.session_date)} ({request.start_time}–{request.end_time}).
      </DialogDescription>

      <div className="mt-4 space-y-4 text-sm">
        <div className="space-y-2">
          <Label htmlFor="leave-substitute-search">Người dạy thay</Label>
          <Input
            id="leave-substitute-search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm giảng viên của tổ chức theo tên"
            aria-describedby="leave-substitute-hint"
          />
          <OptionSelect
            aria-label="Chọn người dạy thay"
            value={substitute}
            onValueChange={(next) => {
              setSubstitute(next);
              const picked = items.find((c) => c.id === next);
              if (picked) setChosenLabel(teacherDisplayName(picked));
              approve.reset();
            }}
            options={options}
            aria-invalid={busyError || undefined}
          />
          <p id="leave-substitute-hint" className="text-xs text-muted-foreground">
            {candidates.isError
              ? "Không tải được danh sách giảng viên. Bạn vẫn có thể duyệt mà không đổi người dạy thay."
              : candidates.isFetching
                ? "Đang tìm giảng viên…"
                : "Chỉ hiện giảng viên của tổ chức. Người có buổi dạy trùng giờ không chọn được."}
          </p>
        </div>

        <Textarea
          label="Ghi chú cho giảng viên (tuỳ chọn)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={REJECT_REASON_MAX_LEN}
          rows={3}
        />

        {approve.error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {describeLeaveError(approve.error)}
          </p>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Huỷ
        </Button>
        <Button isLoading={approve.isPending} onClick={submit} data-testid="approve-leave-confirm">
          Xác nhận duyệt
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
