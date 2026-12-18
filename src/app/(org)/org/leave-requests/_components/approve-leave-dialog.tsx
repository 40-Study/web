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
import { describeLeaveError, isLeaveDeadEnd, isLeaveErrorCode, teacherDisplayName } from "../_lib/leave-labels";

/** Giá trị của ô chọn: giữ người giảng viên đề xuất (hoặc không ai nếu đơn không đề xuất). */
const KEEP_PROPOSED = "";
/** Trần số ứng viên backend trả: danh sách ngắn hơn trần là đầy đủ (vắng ai thì người đó không còn hợp lệ). */
const CANDIDATE_CAP = 20;

interface ApproveLeaveDialogProps {
  request: TeacherLeaveRequest | null;
  onClose: () => void;
  onApproved: () => void;
  /** Lỗi ngõ cụt (đơn đã xử lý, quá hạn phí sàn, lớp lưu trữ, buổi huỷ/kết thúc): nơi gọi đóng dialog + chi tiết và báo. */
  onDeadEnd: (error: unknown) => void;
}

/**
 * Duyệt đơn nghỉ: chọn (hoặc đổi) người dạy thay trong số giảng viên của tổ chức, ghi chú tuỳ chọn. Người đang có buổi trùng
 * giờ (kể cả người giảng viên đã đề xuất) được đánh dấu và không chọn được; backend vẫn kiểm lại lúc duyệt (409
 * ERR_SUBSTITUTE_BUSY hiện ngay trong dialog). Đang gửi thì không đóng được (Huỷ, Esc, bấm ra ngoài) và không gửi hai lần.
 */
export function ApproveLeaveDialog({ request, onClose, onApproved, onDeadEnd }: ApproveLeaveDialogProps) {
  const approve = useApproveLeave();
  const close = () => {
    if (approve.isPending) return;
    approve.reset();
    onClose();
  };
  return (
    <Dialog open={!!request} onOpenChange={(next) => !next && close()}>
      {request && (
        <ApproveLeaveBody
          key={request.id}
          request={request}
          approve={approve}
          onClose={close}
          onApproved={() => {
            approve.reset();
            onApproved();
          }}
          onDeadEnd={(err) => {
            approve.reset();
            onDeadEnd(err);
          }}
        />
      )}
    </Dialog>
  );
}

interface BodyProps {
  request: TeacherLeaveRequest;
  approve: ReturnType<typeof useApproveLeave>;
  onClose: () => void;
  onApproved: () => void;
  onDeadEnd: (error: unknown) => void;
}

function ApproveLeaveBody({ request, approve, onClose, onApproved, onDeadEnd }: BodyProps) {
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [substitute, setSubstitute] = useState(KEEP_PROPOSED);
  const [chosenLabel, setChosenLabel] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(keyword.trim()), 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const candidates = useLeaveSubstituteCandidates(request.id, debounced);
  // Danh sách không lọc từ khoá (cùng khoá query khi chưa gõ gì): tra trạng thái của người giảng viên đã đề xuất.
  const unfiltered = useLeaveSubstituteCandidates(request.id, "");
  const proposedId = request.substitute_teacher_id;
  const proposedName = request.substitute_teacher_name || "người giảng viên đề xuất";
  const proposed = proposedId ? unfiltered.data?.find((c) => c.id === proposedId) : undefined;
  const proposedBusy = !!proposed?.busy;
  const proposedMissing =
    !!proposedId && !!unfiltered.data && !proposed && unfiltered.data.length < CANDIDATE_CAP;

  const items = (candidates.data ?? []).filter((c) => c.id !== proposedId);
  // Người đã chọn vẫn nằm trong ô chọn khi đổi từ khoá làm họ rơi khỏi kết quả tìm.
  const keepChosen = substitute !== KEEP_PROPOSED && !items.some((c) => c.id === substitute);
  // Chỉ nói "buổi sẽ bị huỷ" khi backend thật sự huỷ (cờ tính cùng luật với lúc duyệt): trợ giảng nghỉ hoặc buổi đã có người khác dạy
  // thay thì không chọn người dạy thay vẫn giữ buổi.
  const cancelsWithoutSubstitute = request.cancels_session_without_substitute === true;
  const keepLabel = proposedId
    ? `Giữ người giảng viên đề xuất: ${proposedName}${proposedBusy ? " (trùng lịch dạy)" : ""}`
    : cancelsWithoutSubstitute
      ? "Không chọn người dạy thay (buổi sẽ bị huỷ)"
      : "Không chọn người dạy thay";
  const options = [
    { value: KEEP_PROPOSED, label: keepLabel },
    ...(keepChosen ? [{ value: substitute, label: chosenLabel || "Giảng viên đã chọn" }] : []),
    ...items.map((c) => ({
      value: c.id,
      label: c.busy ? `${teacherDisplayName(c)} (trùng lịch dạy)` : teacherDisplayName(c),
      disabled: c.busy,
    })),
  ];
  const keepingBusy = substitute === KEEP_PROPOSED && proposedBusy;
  const busyError = approve.error && isLeaveErrorCode(approve.error, "ERR_SUBSTITUTE_BUSY");

  const submit = () => {
    if (approve.isPending || keepingBusy) return;
    approve.mutate(
      { requestId: request.id, input: { substitute_teacher_id: substitute || undefined, note: note.trim() || undefined } },
      {
        onSuccess: onApproved,
        onError: (err) => {
          if (isLeaveDeadEnd(err)) onDeadEnd(err);
        },
      }
    );
  };

  const hint = candidates.isError
    ? "Không tải được danh sách giảng viên. Bạn vẫn có thể duyệt mà không đổi người dạy thay."
    : candidates.isFetching
      ? "Đang tìm giảng viên…"
      : "Chỉ hiện giảng viên có thể dạy thay. Người có buổi dạy trùng giờ không chọn được.";

  return (
    <DialogContent data-testid="approve-leave-dialog">
      <DialogTitle>Duyệt đơn xin nghỉ</DialogTitle>
      <DialogDescription>
        {request.teacher_name || "Giảng viên"} nghỉ buổi {request.session_number} lớp {request.class_name || "không tên"}, ngày{" "}
        {formatVnDateOnly(request.session_date)} ({request.start_time}–{request.end_time}).
      </DialogDescription>

      <div className="mt-4 space-y-4 text-sm">
        <div className="space-y-2">
          <Label htmlFor="leave-substitute-search">Người dạy thay</Label>
          <Input
            id="leave-substitute-search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm giảng viên theo tên"
            aria-describedby="leave-substitute-hint"
            disabled={approve.isPending}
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
            disabled={approve.isPending}
            aria-invalid={busyError || keepingBusy || undefined}
            aria-describedby="leave-substitute-hint leave-proposed-hint leave-no-substitute-hint"
          />
          <p id="leave-substitute-hint" className="text-xs text-muted-foreground">
            {hint}
          </p>
          {!proposedId && substitute === KEEP_PROPOSED && cancelsWithoutSubstitute && (
            <p id="leave-no-substitute-hint" className="text-xs text-amber-700 dark:text-amber-400" data-testid="leave-no-substitute-hint">
              Không chọn người dạy thay thì buổi sẽ bị huỷ (bài học dồn sang buổi sau), học viên và phụ huynh sẽ được báo.
            </p>
          )}
          {keepingBusy && (
            <p id="leave-proposed-hint" className="text-xs text-amber-700 dark:text-amber-400">
              {proposedName} đã có buổi dạy khác trùng giờ. Hãy chọn người khác để duyệt.
            </p>
          )}
          {!keepingBusy && proposedMissing && substitute === KEEP_PROPOSED && (
            <p id="leave-proposed-hint" className="text-xs text-amber-700 dark:text-amber-400">
              {proposedName} không còn trong danh sách giảng viên có thể dạy thay (có thể đã rời tổ chức). Giữ người này thì duyệt
              sẽ bị từ chối; hãy chọn người khác.
            </p>
          )}
        </div>

        <Textarea
          label="Ghi chú cho giảng viên (tuỳ chọn)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={REJECT_REASON_MAX_LEN}
          rows={3}
          disabled={approve.isPending}
        />

        {approve.error && !isLeaveDeadEnd(approve.error) && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {describeLeaveError(approve.error)}
          </p>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={approve.isPending}>
          Huỷ
        </Button>
        <Button
          isLoading={approve.isPending}
          disabled={keepingBusy}
          aria-describedby={keepingBusy ? "leave-proposed-hint" : undefined}
          onClick={submit}
          data-testid="approve-leave-confirm"
        >
          Xác nhận duyệt
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
