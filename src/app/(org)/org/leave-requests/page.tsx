"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, Lock, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { OptionSelect } from "@/components/common/option-select";
import { QueryState } from "@/components/common/query-state";
import { RejectReasonDialog } from "@/components/admin/review-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { useOrgLeaveRequests, useRejectLeave } from "@/hooks/queries/use-org-leave-requests";
import { useActiveOrgRole, useOrgPermissions, type OrgAreaAccess } from "@/hooks/queries/use-org-permissions";
import { lastPageToClampTo } from "@/lib/clamp-page";
import { ApiError } from "@/lib/errors";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import { TEACHER_LEAVE_STATUSES, type TeacherLeaveRequest, type TeacherLeaveStatus } from "@/services/org-leave-review.service";
import { useAuthStore } from "@/stores/auth.store";
import { ApproveLeaveDialog } from "./_components/approve-leave-dialog";
import { LeaveDetailSheet } from "./_components/leave-detail-sheet";
import {
  LEAVE_FEE_LOCKED_MESSAGE,
  LEAVE_STATUS_FILTERS,
  describeLeaveError,
  isLeaveDeadEnd,
  leaveStatusLabel,
  leaveStatusVariant,
} from "./_lib/leave-labels";

const PAGE_SIZE = 20;
/** Số đơn đọc thêm để dựng ô lọc giảng viên (giảng viên có đơn trong bộ lọc trạng thái/ngày hiện tại). */
const TEACHER_FACET_SIZE = 50;
/** Giá trị `?status=` cho "Tất cả" (không có `status` trên URL = mặc định "Chờ duyệt"). */
const STATUS_ALL = "all";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

function parseStatus(value: string | null): TeacherLeaveStatus | "" {
  if (value === null) return "pending";
  if (value === STATUS_ALL) return "";
  return (TEACHER_LEAVE_STATUSES as readonly string[]).includes(value) ? (value as TeacherLeaveStatus) : "pending";
}

function parseDate(value: string | null): string {
  return value && DATE_RE.test(value) ? value : "";
}

/**
 * Đơn xin nghỉ của giảng viên trong tổ chức đang chọn (GD2 W2b, ORG-2.8): lọc trạng thái / ngày của buổi / giảng viên (trên
 * URL: ?status=&teacher_id=&from=&to=&page=, như /org/audit-logs), xem chi tiết buổi bị ảnh hưởng, duyệt (chọn người dạy thay
 * trong tổ chức) hoặc từ chối kèm lý do. Cổng trang: chủ tổ chức hoặc ORG_LEAVE_APPROVE ở tổ chức đang chọn (cùng luật menu).
 * Tổ chức quá hạn phí sàn: chỉ xem (backend gắn fee_locked từng đơn, nút ghi bị khoá).
 * Khác /teacher/absence-requests (đơn xin phép vắng của HỌC VIÊN).
 */
export default function OrgLeaveRequestsPage() {
  // Cùng nguồn tổ chức với useOrgPermissions (vai đang dùng), để cổng quyền và danh sách luôn nói về một tổ chức.
  const role = useActiveOrgRole();
  const orgId = role.orgId;
  const sessionStatus = useAuthStore((s) => s.sessionStatus);
  const perms = useOrgPermissions();
  const access: OrgAreaAccess =
    sessionStatus === "checking"
      ? "loading"
      : role.isOwner
        ? "allowed"
        : perms.status === "ready"
          ? perms.hasAny(["ORG_LEAVE_APPROVE"])
            ? "allowed"
            : "denied"
          : perms.status === "none"
            ? "denied"
            : perms.status;
  const router = useRouter();
  const pathname = usePathname();

  // Đổi tổ chức: bộ lọc trên URL (giảng viên, ngày, trang) thuộc tổ chức cũ nên xoá hết. Bỏ qua lần render đầu để link chia
  // sẻ có bộ lọc vẫn giữ nguyên.
  const prevOrgId = useRef(orgId);
  useEffect(() => {
    if (prevOrgId.current === orgId) return;
    prevOrgId.current = orgId;
    router.replace(pathname, { scroll: false });
  }, [orgId, pathname, router]);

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
  if (access === "denied") return <LeaveDenied />;
  return (
    // useSearchParams cần Suspense boundary khi Next prerender trang client.
    <Suspense fallback={null}>
      {/* Đổi tổ chức thì dựng lại từ đầu: đơn đang mở và dialog thuộc tổ chức cũ. */}
      <LeaveRequestsView key={orgId} orgId={orgId} onForbidden={perms.refetch} />
    </Suspense>
  );
}

function LeaveDenied() {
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

function LeaveRequestsView({ orgId, onForbidden }: { orgId: string; onForbidden: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = parseStatus(searchParams.get("status"));
  const teacherId = searchParams.get("teacher_id") ?? "";
  const from = parseDate(searchParams.get("from"));
  const to = parseDate(searchParams.get("to"));
  const page = parsePage(searchParams.get("page"));

  const [openId, setOpenId] = useState<string | null>(null);
  const [approving, setApproving] = useState<TeacherLeaveRequest | null>(null);
  const [rejecting, setRejecting] = useState<TeacherLeaveRequest | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Query MỚI NHẤT đã ghi (hai thay đổi liên tiếp trước khi kịp render lại không ghi đè nhau), đồng bộ lại theo URL.
  const latestQuery = useRef(searchParams.toString());
  useEffect(() => {
    latestQuery.current = searchParams.toString();
  }, [searchParams]);
  const updateQuery = (patch: Record<string, string | number | null>) => {
    const next = new URLSearchParams(latestQuery.current);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "" || (key === "page" && value === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    latestQuery.current = qs;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const changeFilter = (patch: Record<string, string | null>) => {
    updateQuery({ ...patch, page: null });
    setOpenId(null);
  };

  const dateRangeInvalid = !!from && !!to && from > to;
  const range = dateRangeInvalid ? { from: "", to: "" } : { from, to };
  const list = useOrgLeaveRequests(
    orgId,
    { status, teacher_id: teacherId, ...range, page, page_size: PAGE_SIZE },
    { enabled: !dateRangeInvalid }
  );
  // Ô lọc giảng viên: giảng viên có đơn trong bộ lọc trạng thái/ngày (không lọc giảng viên), đọc một lần tối đa 50 đơn.
  const facet = useOrgLeaveRequests(orgId, { status, ...range, page: 1, page_size: TEACHER_FACET_SIZE }, { enabled: !dateRangeInvalid });
  const reject = useRejectLeave();

  const forbidden = list.error instanceof ApiError && list.error.status === 403 && list.error.code === "ERR_FORBIDDEN";
  // Mất quyền giữa chừng (vai bị đổi): tải lại tập quyền để menu và cổng trang khớp với backend.
  useEffect(() => {
    if (forbidden) onForbidden();
  }, [forbidden, onForbidden]);

  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const totalPages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));
  const feeLocked = items.some((r) => r.fee_locked) || (facet.data?.items ?? []).some((r) => r.fee_locked);
  const opened = items.find((r) => r.id === openId) ?? null;

  // Trang vượt trang cuối (duyệt hết đơn trang cuối, link cũ ?page=99): kéo về trang cuối thật thay vì hiện trạng thái rỗng.
  // Bỏ qua dữ liệu giữ lại từ khoá truy vấn trước (keepPreviousData).
  const clampTo = lastPageToClampTo(
    page,
    !list.isPlaceholderData && list.data ? Math.ceil(list.data.total / PAGE_SIZE) : undefined
  );
  useEffect(() => {
    if (clampTo !== null) updateQuery({ page: clampTo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clampTo]);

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
  const focusHeading = () => setTimeout(() => headingRef.current?.focus(), 0);
  const finishDecision = (message: string) => {
    toast.success(message);
    setApproving(null);
    setRejecting(null);
    setOpenId(null);
    focusHeading();
  };
  // Lỗi ngõ cụt: đơn không còn xử lý được (đã xử lý ở nơi khác, quá hạn phí sàn...). Đóng hết, báo, làm mới danh sách.
  const deadEnd = (err: unknown) => {
    toast.error(describeLeaveError(err));
    setApproving(null);
    setRejecting(null);
    setOpenId(null);
    void list.refetch();
    focusHeading();
  };

  if (forbidden) return <LeaveDenied />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">
            Đơn nghỉ của giảng viên{list.data ? ` (${list.data.total})` : ""}
          </h2>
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
            onPressedChange={() => changeFilter({ status: f.value === "pending" ? null : f.value || STATUS_ALL })}
            className="h-auto min-w-0 rounded-full border border-border px-3 py-1 font-normal text-muted-foreground hover:text-foreground data-[state=on]:border-primary-600 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-500/10 dark:data-[state=on]:text-primary-300"
          >
            {f.label}
          </Toggle>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="leave-teacher-filter">Giảng viên</Label>
          <OptionSelect
            id="leave-teacher-filter"
            aria-describedby="leave-teacher-hint"
            value={teacherId}
            onValueChange={(next) => changeFilter({ teacher_id: next })}
            options={teacherOptions}
          />
          <p id="leave-teacher-hint" className="text-xs text-muted-foreground">
            Chỉ gồm giảng viên có đơn trong trạng thái và khoảng ngày đang lọc.
          </p>
        </div>
        <Input
          type="date"
          label="Từ ngày"
          value={from}
          max={to || undefined}
          onChange={(e) => changeFilter({ from: e.target.value })}
        />
        <Input
          type="date"
          label="Đến ngày"
          value={to}
          min={from || undefined}
          onChange={(e) => changeFilter({ to: e.target.value })}
          aria-invalid={dateRangeInvalid || undefined}
          aria-describedby={dateRangeInvalid ? "leave-date-error" : undefined}
        />
      </div>
      {dateRangeInvalid && (
        <p id="leave-date-error" role="alert" className="text-xs text-red-600 dark:text-red-400">
          Từ ngày phải trước hoặc cùng ngày với Đến ngày.
        </p>
      )}

      {!dateRangeInvalid && (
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
                  aria-label={`Xem đơn nghỉ của ${r.teacher_name || "giảng viên"}, buổi ${r.session_number} lớp ${r.class_name || "không tên"}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">{r.teacher_name || "Giảng viên"}</span>
                    <span className="block text-sm text-muted-foreground">
                      {r.class_name || "Lớp không tên"} · Buổi {r.session_number} · {formatVnDateOnly(r.session_date)} {r.start_time}–
                      {r.end_time}
                    </span>
                  </span>
                  <Badge variant={leaveStatusVariant(r.status)}>{leaveStatusLabel(r.status)}</Badge>
                </Button>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <nav aria-label="Phân trang" className="flex items-center justify-center gap-3 pt-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => updateQuery({ page: page - 1 })}>
                Trước
              </Button>
              <span className="text-sm text-muted-foreground">
                Trang {Math.min(page, totalPages)} / {totalPages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => updateQuery({ page: page + 1 })}>
                Sau
              </Button>
            </nav>
          )}
        </QueryState>
      )}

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
        onApproved={() => finishDecision("Đã duyệt đơn xin nghỉ")}
        onDeadEnd={deadEnd}
      />
      <RejectReasonDialog
        open={!!rejecting}
        title="Từ chối đơn xin nghỉ"
        description={
          rejecting
            ? `Giảng viên ${rejecting.teacher_name || "xin nghỉ"} sẽ nhận lý do từ chối cho buổi ${rejecting.session_number} lớp ${rejecting.class_name || "không tên"}.`
            : ""
        }
        isPending={reject.isPending}
        // Đang gửi thì không đóng được (Huỷ, Esc, bấm ra ngoài).
        onClose={() => {
          if (!reject.isPending) setRejecting(null);
        }}
        onSubmit={(note) => {
          if (!rejecting || reject.isPending) return;
          reject.mutate(
            { requestId: rejecting.id, note },
            {
              onSuccess: () => finishDecision("Đã từ chối đơn xin nghỉ"),
              onError: (err) => (isLeaveDeadEnd(err) ? deadEnd(err) : toast.error(describeLeaveError(err))),
            }
          );
        }}
      />
    </div>
  );
}
