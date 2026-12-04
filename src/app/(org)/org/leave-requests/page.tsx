"use client";

import { useState } from "react";
import { QueryState } from "@/components/common/query-state";
import { OrgLeaveRequestCard } from "@/components/org/org-leave-request-card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgLeaveRequests } from "@/hooks/queries/use-org-leave-requests";
import { useOrgTeachers } from "@/hooks/queries/use-org-schedule";
import { ORG_LEAVE_STATUS_LABEL, type OrgLeaveStatus } from "@/services/org-leave-request.service";

/** Radix SelectItem không nhận value rỗng: "tất cả" dùng giá trị này, đổi về "" ở ranh giới state. */
const ALL = "__all__";
const STATUSES = Object.keys(ORG_LEAVE_STATUS_LABEL) as OrgLeaveStatus[];

/**
 * Đơn xin nghỉ của giảng viên trong tổ chức đang chọn (ORG-2.8): xem, duyệt (chọn người dạy thay) hoặc từ chối. Danh sách cần
 * ORG_LEAVE_APPROVE; duyệt/từ chối đi qua /leave-requests/:id/approve|reject (cùng quyền, backend tự kiểm). Mặc định "Chờ duyệt".
 */
export default function OrgLeaveRequestsPage() {
  const orgId = useActiveOrgId();
  const [status, setStatus] = useState<OrgLeaveStatus | "">("pending");
  const { data, isLoading, isError, error, refetch } = useOrgLeaveRequests(orgId, { status, page_size: 50 });
  const { data: teachers = [] } = useOrgTeachers(orgId);
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <h2 className="font-heading text-xl font-semibold">Đơn xin nghỉ của giảng viên{data ? ` (${data.total})` : ""}</h2>
      <Label className="flex items-center gap-2 text-sm text-foreground/85">
        Trạng thái
        <Select value={status || ALL} onValueChange={(v) => setStatus(v === ALL ? "" : (v as OrgLeaveStatus))}>
          <SelectTrigger aria-label="Trạng thái" className="h-8 w-auto min-w-[9rem] px-2 py-1 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {ORG_LEAVE_STATUS_LABEL[s]}
              </SelectItem>
            ))}
            <SelectItem value={ALL}>Tất cả</SelectItem>
          </SelectContent>
        </Select>
      </Label>

      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        isEmpty={items.length === 0}
        emptyTitle={status === "pending" ? "Không có đơn nào đang chờ duyệt." : "Không có đơn nào."}
        onRetry={() => refetch()}
      >
        <ul className="space-y-3" data-testid="org-leave-list">
          {items.map((r) => (
            <OrgLeaveRequestCard key={r.id} request={r} teachers={teachers} />
          ))}
        </ul>
      </QueryState>
    </div>
  );
}
