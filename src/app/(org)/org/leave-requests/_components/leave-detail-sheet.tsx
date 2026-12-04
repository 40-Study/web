"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import type { TeacherLeaveRequest } from "@/services/org-leave-review.service";
import { LEAVE_FEE_LOCKED_MESSAGE, leaveStatusLabel, leaveStatusVariant } from "../_lib/leave-labels";

interface LeaveDetailSheetProps {
  request: TeacherLeaveRequest | null;
  /** Người xem có quyền ghi nhưng tổ chức quá hạn phí sàn (hoặc đơn mang fee_locked): chỉ xem. */
  readOnly: boolean;
  onClose: () => void;
  onApprove: (request: TeacherLeaveRequest) => void;
  onReject: (request: TeacherLeaveRequest) => void;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-foreground">{children}</dd>
    </div>
  );
}

/** Chi tiết một đơn nghỉ: buổi bị ảnh hưởng, lý do, người dạy thay, kết quả xử lý; nút duyệt / từ chối khi đơn còn chờ. */
export function LeaveDetailSheet({ request, readOnly, onClose, onApprove, onReject }: LeaveDetailSheetProps) {
  const locked = readOnly || !!request?.fee_locked;
  const pending = request?.status === "pending";
  return (
    <Sheet open={!!request} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {request && (
          <>
            <SheetHeader>
              <SheetTitle>Đơn xin nghỉ của {request.teacher_name || "giảng viên"}</SheetTitle>
              <SheetDescription>Gửi lúc {formatVnDateTime(request.created_at)}</SheetDescription>
            </SheetHeader>

            <div className="mt-4">
              <Badge variant={leaveStatusVariant(request.status)}>{leaveStatusLabel(request.status)}</Badge>
            </div>

            <section aria-labelledby="leave-session-heading" className="mt-6">
              <h3 id="leave-session-heading" className="text-sm font-semibold text-foreground">
                Buổi học bị ảnh hưởng
              </h3>
              <dl className="mt-1">
                <Row label="Lớp">{request.class_name || "Lớp không tên"}</Row>
                <Row label="Buổi">Buổi {request.session_number}</Row>
                <Row label="Thời gian">
                  {formatVnDateOnly(request.session_date)}, {request.start_time}–{request.end_time}
                </Row>
              </dl>
            </section>

            <Separator className="my-4" />

            <dl>
              <Row label="Lý do">{request.reason || "Không ghi lý do"}</Row>
              <Row label="Người dạy thay">
                {request.substitute_teacher_name ||
                  (request.substitute_teacher_id
                    ? "Giảng viên dạy thay"
                    : request.status === "approved" ? "Không có (buổi giữ giảng viên của lớp)"
                      : "Giảng viên không đề xuất")}
              </Row>
              {request.reviewed_at && <Row label="Xử lý lúc">{formatVnDateTime(request.reviewed_at)}</Row>}
              {request.review_note && (
                <Row label={request.status === "rejected" ? "Lý do từ chối" : "Ghi chú"}>{request.review_note}</Row>
              )}
            </dl>

            {pending && locked && (
              <p id="leave-locked-hint" className="mt-6 text-sm text-amber-700 dark:text-amber-400">
                {LEAVE_FEE_LOCKED_MESSAGE}
              </p>
            )}
            {pending && (
              <SheetFooter className="mt-4 gap-2 sm:space-x-0">
                <Button
                  variant="outline"
                  disabled={locked}
                  aria-describedby={locked ? "leave-locked-hint" : undefined}
                  onClick={() => onReject(request)}
                >
                  Từ chối
                </Button>
                <Button disabled={locked} aria-describedby={locked ? "leave-locked-hint" : undefined} onClick={() => onApprove(request)}>
                  Duyệt
                </Button>
              </SheetFooter>
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
