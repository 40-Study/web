"use client";

import { Suspense, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import {
  TimesheetMonthInput,
  TimesheetRowStatus,
  TimesheetSessions,
  workMetrics,
} from "@/components/timesheets/timesheet-details";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useOrgPageAccess } from "@/hooks/queries/use-org-permissions";
import {
  useTimesheetAction,
  useTimesheetIdentity,
  useTimesheetMonth,
  useTimesheetSessions,
  type TimesheetAction,
} from "@/hooks/queries/use-timesheets";
import { ApiError } from "@/lib/errors";
import {
  currentTimesheetMonth,
  describeTimesheetError,
  isTimesheetMonth,
  timesheetFeeLockedMessage,
} from "@/lib/timesheets";
import { formatVnDateTime } from "@/lib/vn-datetime";
import type { TimesheetRow } from "@/types/org-timesheet";

const readPermissions = ["ORG_TIMESHEETS_VIEW", "ORG_TIMESHEETS_APPROVE"] as const;
const writePermissions = ["ORG_TIMESHEETS_APPROVE"] as const;

type OrgAction =
  | { type: "generate" }
  | { type: "lock" }
  | { type: "approve"; teacherId: string; teacherName: string };

const successText = {
  generate: "Đã cập nhật bảng công.",
  approve: "Đã duyệt bảng công.",
  lock: "Đã khoá bảng công tháng.",
};

export default function OrgTimesheetsPage() {
  return (
    <Suspense fallback={<QueryState isLoading>{null}</QueryState>}>
      <OrgTimesheetsRoute />
    </Suspense>
  );
}

function OrgTimesheetsRoute() {
  const { role, perms, access, can } = useOrgPageAccess(readPermissions);
  const { userId, roleId, authenticated } = useTimesheetIdentity();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const currentMonth = currentTimesheetMonth();
  const monthParam = params.get("month");
  const month =
    isTimesheetMonth(monthParam) && monthParam <= currentMonth ? monthParam : currentMonth;

  function changeMonth(value: string) {
    const next = new URLSearchParams(params.toString());
    next.set("month", value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="page-shell page-shell-flush space-y-4">
      <PageHeader
        title="Bảng công"
        description="Đối chiếu và chốt công giảng dạy theo tháng."
        headingLevel="h2"
      />
      {access === "loading" && <QueryState isLoading>{null}</QueryState>}
      {access === "error" && (
        <QueryState isError error="Không thể tải quyền bảng công." onRetry={perms.refetch}>
          {null}
        </QueryState>
      )}
      {access === "denied" && <p role="alert">Bạn không có quyền xem bảng công của tổ chức.</p>}
      {access === "allowed" && authenticated && role.orgId && (
        <OrgTimesheet
          key={JSON.stringify([userId, roleId, role.orgId, month])}
          orgId={role.orgId}
          month={month}
          currentMonth={currentMonth}
          onMonthChange={changeMonth}
          canWrite={can(writePermissions)}
        />
      )}
    </div>
  );
}

function OrgTimesheet({
  orgId,
  month,
  currentMonth,
  onMonthChange,
  canWrite,
}: {
  orgId: string;
  month: string;
  currentMonth: string;
  onMonthChange: (value: string) => void;
  canWrite: boolean;
}) {
  const query = useTimesheetMonth(orgId, month);
  const mutation = useTimesheetAction();
  const [details, setDetails] = useState<TimesheetRow | null>(null);
  const [action, setAction] = useState<OrgAction | null>(null);
  const [feeDeniedAtDataVersion, setFeeDeniedAtDataVersion] = useState<number>();
  const submitting = useRef(false);
  const data = query.data;
  const feeLocked = data?.fee_locked === true || feeDeniedAtDataVersion === query.dataUpdatedAt;
  const mayWrite = canWrite && !!data && !data.locked && !feeLocked && !query.isError;
  const mayLock = mayWrite && month < currentMonth;
  const rows = data?.items ?? [];

  function submit() {
    if (!action || !mayWrite || submitting.current) return;
    if (action.type === "lock" && !mayLock) return;
    if (
      action.type === "approve" &&
      !rows.some((row) => row.teacher_id === action.teacherId && row.status === "confirmed")
    )
      return;
    submitting.current = true;
    const submitted: TimesheetAction = action;
    void mutation
      .mutateAsync({ orgId, month, action: submitted })
      .then(() => toast.success(successText[action.type]))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED") {
          setFeeDeniedAtDataVersion(query.dataUpdatedAt);
          void query.refetch();
        }
        toast.error(describeTimesheetError(error));
      })
      .finally(() => {
        submitting.current = false;
        setAction(null);
      });
  }

  const dialogTitle =
    action?.type === "lock"
      ? "Khoá tháng"
      : action?.type === "approve"
        ? "Duyệt bảng công"
        : "Sinh bảng công";
  const dialogDescription =
    action?.type === "lock"
      ? "Hệ thống sẽ cập nhật và tự duyệt các dòng còn lại, kể cả khi giảng viên chưa xác nhận. Sau khi khoá, bảng công tháng này không thể thay đổi."
      : action?.type === "approve"
        ? `Duyệt bảng công tháng ${month} của ${action.teacherName}.`
        : "Hệ thống sẽ tính lại số liệu giảng dạy. Các dòng có số liệu thay đổi sẽ trở về nháp và cần xác nhận, duyệt lại.";

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <TimesheetMonthInput
          month={month}
          max={currentMonth}
          onChange={onMonthChange}
          disabled={mutation.isPending}
        />
        {data?.locked && (
          <Badge>Đã khoá{data.locked_at ? ` · ${formatVnDateTime(data.locked_at)}` : ""}</Badge>
        )}
        {mayWrite && (
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => setAction({ type: "generate" })}
          >
            {rows.length ? "Sinh lại bảng công" : "Sinh bảng công"}
          </Button>
        )}
        {mayLock && (
          <Button disabled={mutation.isPending} onClick={() => setAction({ type: "lock" })}>
            Khoá tháng
          </Button>
        )}
      </div>
      {feeLocked && (
        <p role="status" className="text-sm text-muted-foreground">
          {timesheetFeeLockedMessage}
        </p>
      )}
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        hasData={!!data}
        error={describeTimesheetError(query.error)}
        onRetry={query.refetch}
        isEmpty={!!data && rows.length === 0}
        emptyTitle={data?.locked ? "Tháng đã khoá không có công" : "Chưa có bảng công tháng này"}
        emptyDescription={
          mayWrite
            ? "Sinh bảng công để tổng hợp các buổi đã dạy."
            : "Bảng công tháng này chưa có dòng nào."
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Giảng viên</TableHead>
              {workMetrics.map((metric) => (
                <TableHead key={metric.key} className="whitespace-nowrap text-right">
                  {metric.label}
                </TableHead>
              ))}
              <TableHead>Trạng thái</TableHead>
              <TableHead>Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.teacher_id}>
                <TableCell className="min-w-36 font-medium">
                  {row.teacher_name || "Giảng viên"}
                </TableCell>
                {workMetrics.map((metric) => (
                  <TableCell key={metric.key} className="text-right tabular-nums">
                    {row[metric.key]}
                  </TableCell>
                ))}
                <TableCell className="min-w-36">
                  <TimesheetRowStatus row={row} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDetails(row)}
                      aria-label={`Xem buổi dạy của ${row.teacher_name || "giảng viên"}`}
                    >
                      Xem buổi dạy
                    </Button>
                    {mayWrite && row.status === "confirmed" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() =>
                          setAction({
                            type: "approve",
                            teacherId: row.teacher_id,
                            teacherName: row.teacher_name,
                          })
                        }
                      >
                        Duyệt
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </QueryState>
      <Dialog
        open={!!details}
        onOpenChange={(open) => {
          if (!open) setDetails(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Buổi dạy của {details?.teacher_name || "giảng viên"}</DialogTitle>
            <DialogDescription>
              Tháng {month}. Số liệu livestream được tổng hợp riêng.
            </DialogDescription>
          </DialogHeader>
          {details && (
            <OrgTimesheetSessions
              orgId={orgId}
              month={month}
              teacherId={details.teacher_id}
              finalized={
                !!data?.locked ||
                rows.some(
                  (row) => row.teacher_id === details.teacher_id && row.status === "approved"
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!action && (mayWrite || mutation.isPending)}
        onOpenChange={(open) => {
          if (!open && !submitting.current) setAction(null);
        }}
        title={dialogTitle}
        description={dialogDescription}
        confirmLabel={dialogTitle}
        destructive={action?.type === "lock"}
        pending={mutation.isPending}
        onConfirm={submit}
      />
    </>
  );
}

function OrgTimesheetSessions({
  orgId,
  month,
  teacherId,
  finalized,
}: {
  orgId: string;
  month: string;
  teacherId: string;
  finalized: boolean;
}) {
  const query = useTimesheetSessions(orgId, month, teacherId);
  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={describeTimesheetError(query.error)}
      onRetry={query.refetch}
      hasData={!!query.data}
    >
      <TimesheetSessions sessions={query.data?.items ?? []} finalized={finalized} />
    </QueryState>
  );
}
