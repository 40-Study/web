"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { OptionSelect } from "@/components/common/option-select";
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
import { Label } from "@/components/ui/label";
import {
  useMyTimesheet,
  useTimesheetAction,
  useTimesheetIdentity,
  useTimesheetOrganizations,
} from "@/hooks/queries/use-timesheets";
import { ApiError } from "@/lib/errors";
import {
  currentTimesheetMonth,
  describeTimesheetError,
  hasTimesheetWork,
  timesheetFeeLockedMessage,
} from "@/lib/timesheets";
import { useAuthStore } from "@/stores/auth.store";
import type { TimesheetOrganization } from "@/types/org-timesheet";

export default function TeacherTimesheetsPage() {
  const { userId, roleId, authenticated } = useTimesheetIdentity();
  const activeOrgId = useAuthStore((s) => s.activeOrg?.id) ?? "";

  return (
    <div className="page-shell page-shell-flush space-y-4">
      <PageHeader
        title="Bảng công của tôi"
        description="Đối chiếu buổi dạy và xác nhận công theo tháng."
      />
      {authenticated && userId && (
        <TeacherTimesheetScope
          key={JSON.stringify([userId, roleId, activeOrgId])}
          activeOrgId={activeOrgId}
        />
      )}
    </div>
  );
}

function TeacherTimesheetScope({ activeOrgId }: { activeOrgId: string }) {
  const currentMonth = currentTimesheetMonth();
  const [month, setMonth] = useState(currentMonth);
  const [orgId, setOrgId] = useState<string | null>(null);
  const organizations = useTimesheetOrganizations(month);
  const items = organizations.data?.items ?? [];
  const preferredOrgId = orgId ?? activeOrgId;
  const selected =
    items.find((org) => org.id === preferredOrgId) ?? (items.length === 1 ? items[0] : undefined);

  function selectMonth(nextMonth: string) {
    if (selected) setOrgId(selected.id);
    setMonth(nextMonth);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <TimesheetMonthInput month={month} max={currentMonth} onChange={selectMonth} />
        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <Label htmlFor="timesheet-organization">Tổ chức</Label>
            <OptionSelect
              id="timesheet-organization"
              placeholder="Chọn tổ chức"
              value={selected?.id ?? ""}
              onValueChange={setOrgId}
              options={items.map((org) => ({ value: org.id, label: org.name }))}
              className="w-56"
            />
          </div>
        )}
      </div>
      <QueryState
        isLoading={organizations.isLoading}
        isError={organizations.isError}
        onRetry={organizations.refetch}
        error={describeTimesheetError(organizations.error)}
        hasData={!!organizations.data}
        isEmpty={items.length === 0}
        emptyTitle="Không có tổ chức để xem bảng công"
        emptyDescription="Bạn có thể chọn tháng khác để xem công đã ghi nhận."
      >
        {selected ? (
          <MyTimesheet
            key={JSON.stringify([selected.id, month])}
            organization={selected}
            month={month}
          />
        ) : (
          <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
            Chọn tổ chức để xem bảng công tháng này.
          </p>
        )}
      </QueryState>
    </>
  );
}

function MyTimesheet({
  organization,
  month,
}: {
  organization: TimesheetOrganization;
  month: string;
}) {
  const query = useMyTimesheet(organization.id, month);
  const mutation = useTimesheetAction();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feeDeniedAtDataVersion, setFeeDeniedAtDataVersion] = useState<number>();
  const submitting = useRef(false);
  const data = query.data;
  const row = data?.timesheet;
  const feeLocked =
    feeDeniedAtDataVersion === query.dataUpdatedAt ||
    (data?.fee_locked ?? organization.fee_locked) === true;
  const noWork = !!row && !row.persisted && !hasTimesheetWork(row);
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  const canConfirm =
    !!row && !data?.locked && !feeLocked && !query.isError && row.status === "draft" && !noWork;

  function confirm() {
    if (!canConfirm || submitting.current) return;
    submitting.current = true;
    void mutation
      .mutateAsync({ orgId: organization.id, month, action: { type: "confirm" } })
      .then(() => toast.success("Đã xác nhận bảng công."))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED") {
          setFeeDeniedAtDataVersion(query.dataUpdatedAt);
          void query.refetch();
        }
        toast.error(describeTimesheetError(error));
      })
      .finally(() => {
        submitting.current = false;
        setConfirmOpen(false);
      });
  }

  return (
    <QueryState
      isLoading={query.isLoading}
      isError={notFound ? false : query.isError}
      hasData={!!data}
      error={describeTimesheetError(query.error)}
      onRetry={query.refetch}
      isEmpty={notFound || noWork}
      emptyTitle="Chưa có bảng công tháng này"
      emptyDescription="Bạn có thể chọn tháng khác để xem công đã ghi nhận."
    >
      {data && row && (
        <div className="space-y-5">
          <section className="rounded-xl border p-4" aria-labelledby="timesheet-summary">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <h2 id="timesheet-summary" className="font-semibold">
                  Tổng công tháng {month}
                </h2>
                <div className="flex flex-wrap items-start gap-2">
                  <TimesheetRowStatus row={row} />
                  {data.locked && <Badge>Đã khoá</Badge>}
                </div>
              </div>
              {canConfirm && (
                <Button onClick={() => setConfirmOpen(true)} disabled={mutation.isPending}>
                  Xác nhận công
                </Button>
              )}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {workMetrics.map((metric) => (
                <div key={metric.key} className="rounded-lg bg-muted/60 p-3">
                  <dt className="text-sm text-muted-foreground">{metric.label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">{row[metric.key]}</dd>
                </div>
              ))}
            </dl>
            {feeLocked && (
              <p role="status" className="mt-3 text-sm text-muted-foreground">
                {timesheetFeeLockedMessage}
              </p>
            )}
          </section>
          <section className="space-y-2" aria-labelledby="timesheet-sessions">
            <h2 id="timesheet-sessions" className="font-semibold">
              Buổi dạy theo lớp
            </h2>
            <TimesheetSessions
              sessions={data.sessions}
              finalized={data.locked || row.status === "approved"}
            />
          </section>
          <ConfirmDialog
            open={confirmOpen && (canConfirm || mutation.isPending)}
            onOpenChange={(open) => {
              if (!open && !submitting.current) setConfirmOpen(false);
            }}
            title="Xác nhận bảng công"
            description={`Tháng ${month} tại ${organization.name}: ${row.sessions_count} buổi dạy, ${row.taught_minutes} phút dạy và ${row.live_sessions} buổi livestream (${row.live_minutes} phút).`}
            confirmLabel="Xác nhận công"
            pending={mutation.isPending}
            onConfirm={confirm}
          />
        </div>
      )}
    </QueryState>
  );
}
