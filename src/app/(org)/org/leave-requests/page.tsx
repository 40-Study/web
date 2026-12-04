"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Lock, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { OptionSelect } from "@/components/common/option-select";
import { QueryState } from "@/components/common/query-state";
import { RejectReasonDialog } from "@/components/admin/review-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { useActiveOrgId } from "@/hooks/queries/use-org-area";
import { useOrgLeaveRequests, useRejectLeave } from "@/hooks/queries/use-org-leave-requests";
import { useOrgPermissions, type OrgAreaAccess } from "@/hooks/queries/use-org-permissions";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import type { TeacherLeaveRequest, TeacherLeaveStatus } from "@/services/org-leave-review.service";
import { useAuthStore } from "@/stores/auth.store";
import { ApproveLeaveDialog } from "./_components/approve-leave-dialog";
import { LeaveDetailSheet } from "./_components/leave-detail-sheet";
import {
  LEAVE_FEE_LOCKED_MESSAGE,
  LEAVE_STATUS_FILTERS,
  describeLeaveError,
  leaveStatusLabel,
  leaveStatusVariant,
} from "./_lib/leave-labels";

const PAGE_SIZE = 20;
/** Số đơn đọc thêm để dựng ô lọc giảng viên (giảng viên có đơn trong bộ lọc trạng thái/ngày hiện tại). */
const TEACHER_FACET_SIZE = 50;

/**
 * Đơn xin nghỉ của giảng viên trong tổ chức đang chọn (GD2 W2b, ORG-2.8): lọc trạng thái / ngày của buổi / giảng viên, xem chi
 * tiết buổi bị ảnh hưởng, duyệt (chọn người dạy thay trong tổ chức) hoặc từ chối kèm lý do. Cổng trang: ORG_LEAVE_APPROVE ở tổ
 * chức đang chọn (useOrgPermissions). Tổ chức quá hạn phí sàn: chỉ xem (backend gắn fee_locked từng đơn, nút ghi bị khoá).
 * Khác /teacher/absence-requests (đơn xin phép vắng của HỌC VIÊN).
 */
export default function OrgLeaveRequestsPage() {
  const orgId = useActiveOrgId();
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const perms = useOrgPermissions();
  const access: OrgAreaAccess =
    sessionStatus === "checking"
      ? "loading"
      : perms.status === "ready"
        ? perms.hasAny(["ORG_LEAVE_APPROVE"])
          ? "allowed"
          : "denied"
        : perms.status === "none"
          ? "denied"
          : perms.status;

  if (access === "loading") {
    return (
      <div className="space-y-3" role="status">
        <span className="sr-only">Đang kiểm tra quyền</span>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }
  if (!orgId) {
    return (
      <EmptyState
        icon={Building2}
        title="Hãy chọn tổ chức để xem đơn nghỉ"
        description="Đơn xin nghỉ của giảng viên thuộc về từng tổ chức. Chọn tổ chức đang làm việc rồi quay lại trang này."
      />
    );
  }
  if (access === "error") {
    return (
      <QueryState isError onRetry={perms.refetch}>
        {null}
      </QueryState>
    );
  }
  if (access === "denied") {
    return (
      <EmptyState
        icon={ShieldOff}
        title="Bạn không có quyền duyệt đơn nghỉ"
        description="Trang này cần quyền duyệt đơn xin nghỉ của giảng viên trong tổ chức đang chọn."
        action={
          <Button asChild variant="outline">
            <Link href="/org">Về trang tổng quan</Link>
          </Button>
        }
      />
    );
  }
  // Đổi tổ chức thì dựng lại từ đầu: bộ lọc giảng viên và đơn đang mở thuộc tổ chức cũ.
  return <LeaveRequestsView key={orgId} orgId={orgId} />;
}

function LeaveRequestsView({ orgId }: { orgId: string }) {
  const [status, setStatus] = useState<TeacherLeaveStatus | "">("pending");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [approving, setApproving] = useState<TeacherLeaveRequest | null>(null);
  const [rejecting, setRejecting] = useState<TeacherLeaveRequest | null>(null);

  const dateRangeInvalid = !!from && !!to && from > to;
  const range = dateRangeInvalid ? { from: "", to: "" } : { from, to };
  const list = useOrgLeaveRequests(orgId, { status, teacher_id: teacherId, ...range, page, page_size: PAGE_SIZE });
  // Ô lọc giảng viên: giảng viên có đơn trong bộ lọc trạng thái/ngày (không lọc giảng viên), đọc một lần tối đa 50 đơn.
  const facet = useOrgLeaveRequests(orgId, { status, ...range, page: 1, page_size: TEACHER_FACET_SIZE });
  const reject = useRejectLeave();

  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const totalPages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));
  const feeLocked = items.some((r) => r.fee_locked) || (facet.data?.items ?? []).some((r) => r.fee_locked);
  const opened = items.find((r) => r.id === openId) ?? null;

  const teacherOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of facet.data?.items ?? []) if (!seen.has(r.teacher_id)) seen.set(r.teacher_id, r.teacher_name || "Giảng viên");
    if (teacherId && !seen.has(teacherId)) {
      const current = items.find((r) => r.teacher_id === teacherId);
      seen.set(teacherId, current?.teacher_name || "Giảng viên đang lọc");
    }
    return [
      { value: "", label: "Tất cả giảng viên" },
      ...[...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], "vi")).map(([value, label]) => ({ value, label })),
    ];
  }, [facet.data, teacherId, items]);

  const filtered = status !== "pending" || !!teacherId || !!from || !!to;
  const resetPage = () => {
    setPage(1);
    setOpenId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-semibold">Đơn nghỉ của giảng viên{list.data ? ` (${list.data.total})` : ""}</h2>
          <p className="text-sm text-muted-foreground">Duyệt đơn xin nghỉ buổi dạy và sắp xếp người dạy thay trong tổ chức.</p>
        </div>
      </div>

      {feeLocked && (
        <p role="status" className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {LEAVE_FEE_LOCKED_MESSAGE}
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái">
        {LEAVE_STATUS_FILTERS.map((f) => (
          <Toggle
            key={f.value || "all"}
            pressed={status === f.value}
            onPressedChange={() => {
              setStatus(f.value);
              resetPage();
            }}
            className="h-auto min-w-0 rounded-full border border-border px-3 py-1 font-normal text-muted-foreground hover:text-foreground data-[state=on]:border-primary-600 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-500/10 dark:data-[state=on]:text-primary-300"
          >
            {f.label}
          </Toggle>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <OptionSelect
          aria-label="Lọc theo giảng viên"
          value={teacherId}
          onValueChange={(next) => {
            setTeacherId(next);
            resetPage();
          }}
          options={teacherOptions}
        />
        <Input
          type="date"
          aria-label="Buổi học từ ngày"
          value={from}
          max={to || undefined}
          onChange={(e) => {
            setFrom(e.target.value);
            resetPage();
          }}
        />
        <Input
          type="date"
          aria-label="Buổi học đến ngày"
          value={to}
          min={from || undefined}
          onChange={(e) => {
            setTo(e.target.value);
            resetPage();
          }}
          aria-invalid={dateRangeInvalid || undefined}
          aria-describedby={dateRangeInvalid ? "leave-date-error" : undefined}
        />
      </div>
      {dateRangeInvalid && (
        <p id="leave-date-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
          Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.
        </p>
      )}

      <QueryState
        hasData={list.data !== undefined}
        isLoading={list.isLoading}
        isError={list.isError}
        error={list.error ? new Error(describeLeaveError(list.error, "Không tải được danh sách đơn nghỉ.")) : null}
        onRetry={() => list.refetch()}
        isEmpty={items.length === 0}
        emptyTitle={filtered ? "Không có đơn phù hợp" : "Không có đơn nào chờ duyệt"}
        emptyDescription={
          filtered ? "Thử đổi bộ lọc trạng thái, giảng viên hoặc ngày." : "Đơn xin nghỉ giảng viên gửi cho lớp của tổ chức sẽ hiện ở đây."
        }
      >
        <ul
          aria-label="Danh sách đơn nghỉ"
          className={cn("divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card", list.isFetching && "opacity-70")}
        >
          {items.map((r) => (
            <li key={r.id}>
              <Button
                variant="ghost"
                onClick={() => setOpenId(r.id)}
                className="h-auto w-full flex-wrap justify-start gap-3 whitespace-normal rounded-none p-4 text-left font-normal hover:bg-muted/50"
                aria-label={`Xem đơn nghỉ của ${r.teacher_name || "giảng viên"}, buổi ${r.session_number} lớp ${r.class_name}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{r.teacher_name || "Giảng viên"}</span>
                  <span className="block text-sm text-muted-foreground">
                    {r.class_name} · Buổi {r.session_number} · {formatVnDateOnly(r.session_date)} {r.start_time}–{r.end_time}
                  </span>
                </span>
                <Badge variant={leaveStatusVariant(r.status)}>{leaveStatusLabel(r.status)}</Badge>
              </Button>
            </li>
          ))}
        </ul>
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Trước
            </Button>
            <span className="text-sm text-muted-foreground">
              Trang {page} / {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Sau
            </Button>
          </div>
        )}
      </QueryState>

      <LeaveDetailSheet
        request={opened}
        readOnly={feeLocked}
        onClose={() => setOpenId(null)}
        onApprove={(r) => setApproving(r)}
        onReject={(r) => setRejecting(r)}
      />
      <ApproveLeaveDialog
        request={approving}
        onClose={() => setApproving(null)}
        onApproved={() => {
          toast.success("Đã duyệt đơn xin nghỉ");
          setApproving(null);
          setOpenId(null);
        }}
      />
      <RejectReasonDialog
        open={!!rejecting}
        title="Từ chối đơn xin nghỉ"
        description={
          rejecting
            ? `Giảng viên ${rejecting.teacher_name || ""} sẽ nhận lý do từ chối cho buổi ${rejecting.session_number} lớp ${rejecting.class_name}.`
            : ""
        }
        isPending={reject.isPending}
        onClose={() => setRejecting(null)}
        onSubmit={(note) => {
          if (!rejecting) return;
          reject.mutate(
            { requestId: rejecting.id, note },
            {
              onSuccess: () => {
                toast.success("Đã từ chối đơn xin nghỉ");
                setRejecting(null);
                setOpenId(null);
              },
              onError: (err) => toast.error(describeLeaveError(err)),
            }
          );
        }}
      />
    </div>
  );
}
