"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAllReports, useUpdateReportStatus } from "@/hooks/queries/use-reports";
import type { Report, ReportModerationAction, ReportStatus } from "@/services/report.service";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { useUrlEnumParam } from "../_lib/use-url-enum-param";
import { ReportActionDialog } from "./_components/report-action-dialog";
import { ReportTargetLabel } from "./_components/report-target-label";
import { REPORT_ACTION_SPECS, isKnownReportAction } from "./_lib/report-actions";
import { HIDDEN_BELOW_SM, MOBILE_SUMMARY, STICKY_ACTION_CELL, STICKY_ACTION_HEAD } from "@/app/(admin)/admin/_lib/sticky-action-column";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

// A-P2-5: trước đây có API nghiệp vụ report (POST/GET/PUT/DELETE /api/reports) nhưng KHÔNG có
// trang admin nào để xử lý — chủ trường không có cách nào nhìn thấy report của học viên. Trang
// này dùng đúng contract endpoint đã có ở backend/internal/router/report_router.go, không thêm
// route mới.
//
// Ghi chú phạm vi (đã ghi trong báo cáo QA A-P0-1): GET/PUT /api/reports hiện CHƯA có permission
// gate ở backend — mọi user đã đăng nhập gọi được, không riêng admin. Đó là việc của lane sửa
// backend (đã có báo cáo riêng), KHÔNG thuộc phạm vi lane web này. Trang admin này vẫn nằm sau
// RoleGuard (SYSTEM_ADMIN/ORG_OWNER) ở layout — chỉ admin mới THẤY được UI, dù API bên dưới có
// đang hở với user khác hay không.

const STATUS_LABEL: Record<ReportStatus, string> = {
  pending: "Chờ xử lý",
  reviewing: "Đang xem xét",
  resolved: "Đã xử lý",
  dismissed: "Đã từ chối",
};

const REASON_LABEL: Record<string, string> = {
  spam: "Spam",
  inappropriate: "Nội dung không phù hợp",
  copyright: "Vi phạm bản quyền",
  harassment: "Quấy rối",
  other: "Khác",
};

const REPORTED_TYPE_LABEL: Record<string, string> = {
  course: "Khoá học",
  review: "Đánh giá",
  discussion: "Thảo luận",
  user: "Người dùng",
  comment: "Bình luận",
  lesson: "Bài học",
};

type StatusFilter = "ALL" | ReportStatus;
const STATUS_FILTERS: readonly StatusFilter[] = ["pending", "reviewing", "resolved", "dismissed", "ALL"];

// QA-C-12: cùng định dạng ngày giờ VN với các màn admin khác (không giây).
const formatDate = (iso?: string) => formatVnDateTime(iso);

export default function AdminModerationPage() {
  // QA8-A11: bộ lọc trạng thái nằm trên URL (?status=), không phải state cục bộ.
  const [statusFilter, setStatusFilter] = useUrlEnumParam<StatusFilter>("status", STATUS_FILTERS, "pending");
  const { data, isLoading, isError, error, refetch } = useAllReports(
    statusFilter === "ALL" ? { page_size: 50 } : { status: statusFilter, page_size: 50 }
  );
  const updateStatus = useUpdateReportStatus();

  const reports = useMemo(() => data?.data ?? [], [data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [confirmAction, setConfirmAction] = useState<{ report: Report; status: ReportStatus } | null>(null);
  const [moderationAction, setModerationAction] = useState<ReportModerationAction | null>(null);

  const selected = useMemo(() => reports.find((r) => r.id === selectedId) || null, [reports, selectedId]);
  const availableActions = (selected?.target?.exists ? selected.target.available_actions : []).filter(
    isKnownReportAction,
  );
  // Lối sang trang người dùng chỉ có nghĩa khi đối tượng còn tồn tại (đã xoá thì không có trang để mở).
  const canOpenUserPage = selected?.reported_type === "user" && selected.target?.exists === true;

  const openReport = (r: Report) => {
    setSelectedId(r.id);
    setModerationAction(null);
    setAdminNotes(r.admin_notes || "");
  };

  const doChangeStatus = (status: ReportStatus) => {
    if (!selected) return;
    updateStatus.mutate({ id: selected.id, data: { status, admin_notes: adminNotes || undefined } });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Báo cáo vi phạm</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Kiểm duyệt báo cáo vi phạm do người dùng gửi (khoá học, đánh giá, thảo luận, người dùng).
          Mở một báo cáo để xem chi tiết và cập nhật trạng thái xử lý.
        </p>
      </div>

      <section className="rounded-xl border bg-card p-3 shadow-sm dark:border-gray-800">
        <ToggleGroup
          type="single"
          aria-label="Lọc theo trạng thái báo cáo"
          value={statusFilter}
          // Radix trả "" khi bấm lại mục đang chọn: bộ lọc luôn phải có một giá trị.
          onValueChange={(next) => next && setStatusFilter(next as StatusFilter)}
          className="flex-wrap justify-start gap-2"
        >
          {STATUS_FILTERS.map((s) => (
            <ToggleGroupItem
              key={s}
              value={s}
              className="h-auto rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground data-[state=on]:bg-primary-600 data-[state=on]:text-white"
            >
              {s === "ALL" ? "Tất cả" : STATUS_LABEL[s]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.8fr_1fr]">
        <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <QueryState
            hasData={data !== undefined}
            isLoading={isLoading}
            isError={isError}
            error={error}
            isEmpty={reports.length === 0}
            emptyTitle="Không có báo cáo nào ở trạng thái này"
            onRetry={() => refetch()}
            className="p-6"
            loadingFallback={<TableSkeleton rows={6} columns={5} />}
          >
            <div className="overflow-auto">
              <Table className="min-w-full text-sm">
                <TableHeader className="bg-muted/50">
                  <TableRow className="border-0">
                    <TableHead className="px-4 py-3 text-left">Đối tượng bị báo cáo</TableHead>
                    <TableHead className="px-4 py-3 text-left">Lý do</TableHead>
                    <TableHead className={`px-4 py-3 text-left ${HIDDEN_BELOW_SM}`}>Trạng thái</TableHead>
                    <TableHead className={`px-4 py-3 text-left ${HIDDEN_BELOW_SM}`}>Gửi lúc</TableHead>
                    <TableHead className={`px-4 py-3 text-left ${STICKY_ACTION_HEAD}`}>Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border">
                  {reports.map((r) => (
                    <TableRow key={r.id} className={cn(selected?.id === r.id ? "bg-primary-50/60 dark:bg-primary-900/20" : "", "border-0")}>
                      <TableCell className="px-4 py-3">
                        <p className="font-medium">{REPORTED_TYPE_LABEL[r.reported_type] ?? r.reported_type}</p>
                        <ReportTargetLabel report={r} />
                        <p className={MOBILE_SUMMARY} data-testid="report-mobile-summary">
                          <span>{STATUS_LABEL[r.status] ?? r.status}</span>
                          <span>Gửi lúc {formatDate(r.created_at)}</span>
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3">{REASON_LABEL[r.reason] ?? r.reason}</TableCell>
                      <TableCell className={`px-4 py-3 ${HIDDEN_BELOW_SM}`}>{STATUS_LABEL[r.status] ?? r.status}</TableCell>
                      <TableCell className={`px-4 py-3 ${HIDDEN_BELOW_SM}`}>{formatDate(r.created_at)}</TableCell>
                      <TableCell className={`px-4 py-3 ${STICKY_ACTION_CELL}`}>
                        <Button type="button" variant="secondary" className="h-7 px-2 text-xs" onClick={() => openReport(r)}>
                          Xem
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </QueryState>
        </div>

        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <h2 className="mb-3 text-base font-semibold">Chi tiết báo cáo</h2>
          {selected ? (
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-muted-foreground">Đối tượng:</span>{" "}
                <ReportTargetLabel report={selected} />
              </p>
              <p><span className="text-muted-foreground">Loại:</span> {REPORTED_TYPE_LABEL[selected.reported_type] ?? selected.reported_type}</p>
              <p className="break-all"><span className="text-muted-foreground">ID đối tượng:</span> {selected.reported_id}</p>
              <p><span className="text-muted-foreground">Lý do:</span> {REASON_LABEL[selected.reason] ?? selected.reason}</p>
              <p><span className="text-muted-foreground">Mô tả:</span> {selected.description || "-"}</p>
              <p><span className="text-muted-foreground">Trạng thái hiện tại:</span> {STATUS_LABEL[selected.status] ?? selected.status}</p>
              <p><span className="text-muted-foreground">Gửi lúc:</span> {formatDate(selected.created_at)}</p>

              <div>
                <Label htmlFor="report-admin-notes" className="mb-1 block text-xs font-medium text-foreground leading-normal">Ghi chú admin</Label>
                <Textarea
                  id="report-admin-notes"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="h-20"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={updateStatus.isPending || selected.status === "reviewing"}
                  onClick={() => doChangeStatus("reviewing")}
                >
                  Đang xem xét
                </Button>
                <Button
                  size="sm"
                  disabled={updateStatus.isPending}
                  onClick={() => setConfirmAction({ report: selected, status: "resolved" })}
                >
                  Đánh dấu đã xử lý
                </Button>
                <Button
                  size="sm"
                  variant="destructiveGhost"
                  disabled={updateStatus.isPending}
                  onClick={() => setConfirmAction({ report: selected, status: "dismissed" })}
                >
                  Từ chối báo cáo
                </Button>
              </div>

              {(availableActions.length > 0 || canOpenUserPage) && (
                <div className="space-y-2 border-t pt-3 dark:border-gray-800">
                  <p className="text-xs font-medium text-foreground">Xử lý đối tượng</p>
                  <div className="flex flex-wrap gap-2">
                    {availableActions.map((action) => (
                      <Button
                        key={action}
                        size="sm"
                        variant={action === "unhide_discussion" ? "outline" : "destructive"}
                        onClick={() => setModerationAction(action)}
                      >
                        {REPORT_ACTION_SPECS[action].button}
                      </Button>
                    ))}
                    {canOpenUserPage && (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/admin/users/${selected.reported_id}`}>Mở trang người dùng để khoá tài khoản</Link>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Chọn một báo cáo để xem chi tiết.</p>
          )}
        </div>
      </div>

      {selected && moderationAction && (
        <ReportActionDialog report={selected} action={moderationAction} onClose={() => setModerationAction(null)} />
      )}

      <Dialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent>
          <DialogTitle>
            {confirmAction?.status === "resolved" ? "Đánh dấu báo cáo đã xử lý?" : "Từ chối báo cáo này?"}
          </DialogTitle>
          <DialogDescription>
            Trạng thái sẽ đổi thành &quot;{confirmAction ? STATUS_LABEL[confirmAction.status] : ""}&quot;. Ghi chú
            admin hiện tại sẽ được lưu kèm theo.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              Huỷ
            </Button>
            <Button
              variant={confirmAction?.status === "dismissed" ? "destructive" : "default"}
              onClick={() => {
                if (confirmAction) doChangeStatus(confirmAction.status);
                setConfirmAction(null);
              }}
            >
              Xác nhận
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
