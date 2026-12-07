"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toTimeOfDay } from "@/lib/class-schedule-validation";
import { myLeaveOutcome, myLeaveStatusLabel, myLeaveStatusVariant } from "@/lib/my-leave-labels";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import type { TeacherLeaveRequest } from "@/services/org-leave-review.service";

/** Một đơn xin nghỉ của giảng viên: buổi bị ảnh hưởng, lý do, người dạy thay, kết quả; đơn chờ duyệt có nút rút. */
export function MyLeaveRequestCard({
  request,
  onWithdraw,
  withdrawing,
}: {
  request: TeacherLeaveRequest;
  onWithdraw: (request: TeacherLeaveRequest) => void;
  withdrawing: boolean;
}) {
  const outcome = myLeaveOutcome(request);
  const proposed = request.substitute_teacher_name?.trim();
  return (
    <li>
      <Card>
        <CardContent className="space-y-2 p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium text-foreground">
                {request.class_name} · Buổi {request.session_number}
              </p>
              <p className="text-muted-foreground">
                {formatVnDateOnly(request.session_date)} · {toTimeOfDay(request.start_time)}–{toTimeOfDay(request.end_time)}
              </p>
            </div>
            <Badge variant={myLeaveStatusVariant(request.status)} className="whitespace-nowrap">
              {myLeaveStatusLabel(request.status)}
            </Badge>
          </div>
          <p>
            <span className="text-muted-foreground">Lý do: </span>
            {request.reason}
          </p>
          {request.status === "pending" && (
            <p className="text-muted-foreground">
              {proposed ? `Bạn đề xuất ${proposed} dạy thay.` : "Bạn chưa đề xuất người dạy thay."}
            </p>
          )}
          {outcome && (
            <p
              className={request.status === "rejected" ? "text-destructive" : "text-foreground"}
              data-testid="leave-outcome"
            >
              {outcome}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground">Gửi lúc {formatVnDateTime(request.created_at)}</span>
            {request.status === "pending" && (
              <Button size="sm" variant="outline" disabled={withdrawing} onClick={() => onWithdraw(request)}>
                Rút đơn
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </li>
  );
}
