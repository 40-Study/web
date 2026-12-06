"use client";

import { useState } from "react";
import {
  useAdminTeacherApplications,
  useApproveTeacherApplication,
  useRejectTeacherApplication,
} from "@/hooks/queries/use-teacher-application";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Can } from "@/components/guards";
import { PERMISSIONS } from "@/lib/permissions";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/admin/option-select";
import { ApproveConfirmDialog, RejectReasonDialog } from "@/components/admin/review-dialogs";
import { TeacherApplicationDetailDialog } from "@/components/admin/teacher-application-detail-dialog";
import { formatDate } from "@/lib/utils";
import {
  TEACHER_APPROVAL_STATUSES,
  TEACHER_APPROVAL_STATUS_LABEL,
  type TeacherApplicationItem,
  type TeacherApprovalStatus,
} from "@/types/approval";

import { useUrlEnumParam } from "../_lib/use-url-enum-param";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const LIMIT = 20;

const STATUS_VARIANT: Record<TeacherApprovalStatus, "success" | "warning" | "destructive"> = {
  pending: "warning",
  approved: "success",
  rejected: "destructive",
};

const ACTION_BTN = "h-7 px-2 text-xs";

const STATUS_OPTIONS = TEACHER_APPROVAL_STATUSES.map((s) => ({ value: s, label: TEACHER_APPROVAL_STATUS_LABEL[s] }));

function isApprovalStatus(value: string): value is TeacherApprovalStatus {
  return (TEACHER_APPROVAL_STATUSES as readonly string[]).includes(value);
}

export default function AdminTeacherApplicationsPage() {
  // QA8-A11: bộ lọc trạng thái nằm trên URL (?status=), không phải state cục bộ.
  const [status, setStatus] = useUrlEnumParam<TeacherApprovalStatus>("status", TEACHER_APPROVAL_STATUSES, "pending");
  const [keyword, setKeyword] = useState("");
  const debouncedKeyword = useDebouncedValue(keyword.trim(), 300);
  const [page, setPage] = useState(1);

  const [detail, setDetail] = useState<TeacherApplicationItem | null>(null);
  const [approveTarget, setApproveTarget] = useState<TeacherApplicationItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TeacherApplicationItem | null>(null);

  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAdminTeacherApplications({
    status,
    keyword: debouncedKeyword || undefined,
    page,
    limit: LIMIT,
  });
  const approveMutation = useApproveTeacherApplication();
  const rejectMutation = useRejectTeacherApplication();

  const items = data?.items ?? [];

  const onConfirmApprove = () => {
    if (!approveTarget) return;
    approveMutation.mutate(approveTarget.user_id, { onSuccess: () => setApproveTarget(null) });
  };

  const onSubmitReject = (reason: string) => {
    if (!rejectTarget) return;
    rejectMutation.mutate(
      { userId: rejectTarget.user_id, reason },
      { onSuccess: () => setRejectTarget(null) }
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Duyệt giáo viên</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hồ sơ ứng tuyển giảng viên — duyệt để cấp vai trò giảng viên, hoặc từ chối kèm lý do.
        </p>
      </div>

      <section className="rounded-2xl border bg-card p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo họ tên hoặc email..."
            aria-label="Tìm hồ sơ"
          />
          <OptionSelect
            value={status}
            aria-label="Lọc theo trạng thái"
            data-testid="application-status-filter"
            onValueChange={(next) => {
              if (isApprovalStatus(next)) setStatus(next);
              setPage(1);
            }}
            options={STATUS_OPTIONS}
          />
        </div>
      </section>

      <RefetchIndicator active={isPlaceholderData} />
      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={!isLoading && items.length === 0}
        emptyTitle="Không có hồ sơ nào"
        emptyDescription={
          status === "pending" ? "Hiện không có hồ sơ nào chờ duyệt." : "Không có hồ sơ khớp bộ lọc."
        }
        loadingFallback={<TableSkeleton rows={6} columns={5} />}
      >
        <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className="overflow-auto">
            <Table className="min-w-full text-sm">
              <TableHeader className="bg-muted/50">
                <TableRow className="border-0">
                  <TableHead className="px-4 py-3 text-left">Họ tên</TableHead>
                  <TableHead className="px-4 py-3 text-left">Chuyên môn</TableHead>
                  <TableHead className="px-4 py-3 text-left">Kinh nghiệm</TableHead>
                  <TableHead className="px-4 py-3 text-left">Nộp lại</TableHead>
                  <TableHead className="px-4 py-3 text-left">Ngày cập nhật</TableHead>
                  <TableHead className="px-4 py-3 text-left">Trạng thái</TableHead>
                  <TableHead className="px-4 py-3 text-left" />
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {items.map((app) => (
                  <TableRow key={app.profile_id} data-testid={`application-row-${app.user_id}`} className="border-0">
                    <TableCell className="px-4 py-3">
                      <p className="font-medium">{app.full_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{app.email}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3">{app.specialization || "—"}</TableCell>
                    <TableCell className="px-4 py-3">
                      {app.experience_years != null ? `${app.experience_years} năm` : "—"}
                    </TableCell>
                    <TableCell className="px-4 py-3">{app.resubmission_count}</TableCell>
                    <TableCell className="px-4 py-3 text-muted-foreground">{formatDate(app.updated_at)}</TableCell>
                    <TableCell className="px-4 py-3">
                      <Badge variant={STATUS_VARIANT[app.approval_status]}>
                        {TEACHER_APPROVAL_STATUS_LABEL[app.approval_status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="secondary" className={ACTION_BTN} onClick={() => setDetail(app)}>
                          Xem chi tiết
                        </Button>
                        {/* Chỉ hồ sơ pending mới duyệt/từ chối được (backend 400 APPLICATION_NOT_PENDING). */}
                        {app.approval_status === "pending" && (
                          <Can permission={PERMISSIONS.MANAGE_ROLES}>
                            <Button
                              type="button"
                              onClick={() => setApproveTarget(app)}
                              data-testid="application-approve"
                              className={`${ACTION_BTN} bg-green-700 hover:bg-green-800 dark:hover:bg-green-800`}
                            >
                              Duyệt
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              onClick={() => setRejectTarget(app)}
                              data-testid="application-reject"
                              className={ACTION_BTN}
                            >
                              Từ chối
                            </Button>
                          </Can>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
            <span>
              Trang {data.page}/{data.total_pages} — {data.total_count} hồ sơ
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Trước
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)}>
                Sau
              </Button>
            </div>
          </div>
        )}
      </QueryState>

      <TeacherApplicationDetailDialog application={detail} onClose={() => setDetail(null)} />

      <ApproveConfirmDialog
        open={!!approveTarget}
        title="Duyệt hồ sơ giảng viên"
        description={
          <>
            Cấp vai trò giảng viên cho <strong>{approveTarget?.full_name || approveTarget?.email}</strong>?
            Người dùng sẽ được chuyển sang khu giáo viên ở lần thao tác kế tiếp.
          </>
        }
        isPending={approveMutation.isPending}
        onConfirm={onConfirmApprove}
        onClose={() => setApproveTarget(null)}
      />

      <RejectReasonDialog
        open={!!rejectTarget}
        title="Từ chối hồ sơ giảng viên"
        description={
          <>
            Hồ sơ của <strong>{rejectTarget?.full_name || rejectTarget?.email}</strong> sẽ bị từ
            chối. Ứng viên thấy lý do và có thể sửa hồ sơ để nộp lại (tối đa 3 lần).
          </>
        }
        isPending={rejectMutation.isPending}
        onSubmit={onSubmitReject}
        onClose={() => setRejectTarget(null)}
      />
    </div>
  );
}
