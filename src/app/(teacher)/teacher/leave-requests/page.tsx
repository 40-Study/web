"use client";

import { useMemo, useState } from "react";
import { CalendarOff } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { OptionSelect } from "@/components/common/option-select";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import { TeacherLeaveRequestDialog } from "@/components/teacher-leave/teacher-leave-request-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useCancelMyLeaveRequest, useMyLeaveRequests } from "@/hooks/queries/use-my-leave-requests";
import { describeMyLeaveError, MY_LEAVE_STATUS_FILTERS } from "@/lib/my-leave-labels";
import { leaveChoiceRange, upcomingLeaveChoices } from "@/lib/teacher-leave-session-choices";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import type { TeacherLeaveRequest, TeacherLeaveStatus } from "@/services/org-leave-review.service";
import { MyLeaveRequestCard } from "./my-leave-request-card";

const PAGE_SIZE = 20;

/**
 * "Đơn xin nghỉ" của giảng viên: tự xin nghỉ một buổi dạy (kèm đề xuất người dạy thay), xem trạng thái/kết quả từng đơn và rút đơn
 * còn chờ duyệt. Người duyệt là quản lý tổ chức (/org/leave-requests). Khác /teacher/absence-requests (đơn xin vắng của HỌC VIÊN).
 */
export default function TeacherLeaveRequestsPage() {
  const [status, setStatus] = useState<TeacherLeaveStatus | "">("pending");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState<TeacherLeaveRequest | null>(null);

  const query = useMyLeaveRequests({ status, page, page_size: PAGE_SIZE });
  const cancel = useCancelMyLeaveRequest();
  // Buổi để chọn trong hộp "Xin nghỉ": chỉ tải khi mở hộp, khoảng cố định theo ngày hôm nay (giờ VN).
  const range = useMemo(() => leaveChoiceRange(), []);
  const timetable = useMyTimetableEntries(dialogOpen ? range : undefined);
  const choices = useMemo(() => upcomingLeaveChoices(timetable.data?.entries ?? []), [timetable.data]);

  const items = query.data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((query.data?.total ?? 0) / PAGE_SIZE));

  const withdraw = () => {
    if (!withdrawing) return;
    cancel.mutate(withdrawing.id, {
      onSuccess: () => toast.success("Đã rút đơn xin nghỉ."),
      onError: (err) => toast.error(describeMyLeaveError(err, "Không rút được đơn. Vui lòng thử lại.")),
      onSettled: () => setWithdrawing(null),
    });
  };

  return (
    <div className="page-shell page-shell-flush space-y-4">
      <PageHeader
        title="Đơn xin nghỉ dạy"
        description="Xin nghỉ một buổi dạy và đề xuất người dạy thay. Quản lý tổ chức sẽ duyệt hoặc từ chối đơn của bạn."
        className="mb-0"
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <CalendarOff className="mr-1 h-4 w-4" aria-hidden="true" /> Xin nghỉ buổi dạy
          </Button>
        }
      />

      <div className="flex flex-wrap gap-3 text-sm">
        <Label className="flex items-center gap-2 text-foreground/85">
          Trạng thái
          <OptionSelect
            aria-label="Trạng thái"
            value={status}
            onValueChange={(v) => {
              setStatus(v as TeacherLeaveStatus | "");
              setPage(1);
            }}
            options={MY_LEAVE_STATUS_FILTERS.map((f) => ({ value: f.value, label: f.label }))}
            className="h-8 w-auto min-w-[9rem] px-2 py-1 text-sm"
          />
        </Label>
      </div>

      <QueryState
        hasData={query.data !== undefined}
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        isEmpty={items.length === 0}
        emptyTitle={status === "pending" ? "Không có đơn nào đang chờ duyệt" : "Không có đơn nào"}
        emptyDescription="Bấm “Xin nghỉ buổi dạy” hoặc mở một buổi trên Lịch giảng dạy để gửi đơn."
      >
        <ul className="space-y-3" data-testid="my-leave-list">
          {items.map((r) => (
            <MyLeaveRequestCard key={r.id} request={r} onWithdraw={setWithdrawing} withdrawing={cancel.isPending} />
          ))}
        </ul>
      </QueryState>

      {pageCount > 1 && (
        <div className="flex items-center justify-between text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Trang trước
          </Button>
          <span className="text-muted-foreground">
            Trang {page} / {pageCount}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
            Trang sau
          </Button>
        </div>
      )}

      <TeacherLeaveRequestDialog open={dialogOpen} onOpenChange={setDialogOpen} choices={choices} />
      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(next) => {
          if (!next && !cancel.isPending) setWithdrawing(null);
        }}
        title="Rút đơn xin nghỉ?"
        description={
          withdrawing
            ? `Đơn xin nghỉ buổi ${withdrawing.session_number} của ${withdrawing.class_name} (${formatVnDateOnly(withdrawing.session_date)}) sẽ được rút. Bạn vẫn phụ trách dạy buổi này.`
            : undefined
        }
        confirmLabel="Rút đơn"
        cancelLabel="Giữ đơn"
        pending={cancel.isPending}
        onConfirm={withdraw}
      />
    </div>
  );
}
