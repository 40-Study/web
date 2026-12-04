"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, CheckCircle2, Inbox, ShieldAlert } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyRoles } from "@/hooks/queries/use-auth";
import {
  useAcceptOwnershipTransfer,
  useCancelOwnershipTransfer,
  useIncomingOwnershipTransfers,
  useOwnershipTransfer,
  type AcceptOwnershipOutcome,
} from "@/hooks/queries/use-org-settings";
import { ApiError } from "@/lib/errors";
import { isUuid } from "@/lib/uuid";
import {
  KEEP_AS_LABELS,
  OWNERSHIP_TRANSFER_OTP_LENGTH,
  acceptOwnershipPath,
  describeOwnershipTransferError,
  formatTransferExpiry,
  transferUserName,
} from "@/lib/org-ownership-transfer";
import type { OwnershipTransfer } from "@/services/org-ownership-transfer.service";
import { useAuthStore } from "@/stores/auth.store";

/** Lỗi làm yêu cầu không còn dùng được: thay form bằng thông báo, không cho nhập tiếp. */
const TERMINAL_CODES = new Set([
  "ERR_OTP_TOO_MANY_ATTEMPTS",
  "TRANSFER_NOT_FOUND",
  "TRANSFER_STALE",
  "ORG_NOT_ACTIVE",
  "ORG_NOT_FOUND",
]);

/** Lỗi thuộc chính mã vừa nhập: hiện tại ô mã. Lỗi khác (phí sàn, hệ thống gián đoạn...) hiện ở mức form. */
const OTP_FIELD_CODES = new Set(["ERR_INVALID_OTP", "ERR_VALIDATION"]);

function isTerminalError(error: unknown): boolean {
  return error instanceof ApiError && (TERMINAL_CODES.has(error.code) || error.status === 404);
}

/**
 * Người nhận xác nhận chuyển quyền sở hữu tổ chức (GD0 W0d, API §3c) bằng mã 6 chữ số gửi tới email của họ.
 * `?org=<id>`: yêu cầu của tổ chức đó. Không có `org`: liệt kê yêu cầu đang chờ mà người dùng là người nhận.
 */
export default function AcceptOwnershipTransferPage() {
  return (
    // useSearchParams cần Suspense boundary khi Next prerender trang client.
    <Suspense fallback={null}>
      <AcceptOwnershipTransfer />
    </Suspense>
  );
}

function AcceptOwnershipTransfer() {
  const orgId = useSearchParams().get("org")?.trim() ?? "";
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-xl font-semibold text-foreground">
          Nhận quyền sở hữu tổ chức
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chủ tổ chức muốn chuyển vai Chủ tổ chức cho bạn. Nhập mã xác nhận trong email để nhận
          quyền.
        </p>
      </div>
      {!orgId ? (
        <IncomingTransfers />
      ) : isUuid(orgId) ? (
        <AcceptForOrg key={orgId} orgId={orgId} />
      ) : (
        <EmptyState
          icon={ShieldAlert}
          title="Liên kết không hợp lệ"
          description="Liên kết nhận quyền sở hữu bị thiếu hoặc sai. Hãy mở lại liên kết trong email, hoặc xem các yêu cầu đang chờ bạn."
          action={
            <Button asChild variant="outline">
              <Link href="/ownership-transfer/accept">Xem yêu cầu đang chờ</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}

function useOrgName(orgId: string): string {
  const myRoles = useMyRoles();
  const storeRoles = useAuthStore((s) => s.roles);
  const roles = myRoles.data?.roles ?? storeRoles ?? [];
  return roles.find((r) => r.organization_id === orgId)?.organization_name?.trim() || "tổ chức";
}

function IncomingTransfers() {
  const myRoles = useMyRoles();
  const orgIds = useMemo(
    () =>
      Array.from(
        new Set(
          (myRoles.data?.roles ?? []).flatMap((r) => (r.organization_id ? [r.organization_id] : []))
        )
      ),
    [myRoles.data]
  );
  const incoming = useIncomingOwnershipTransfers(orgIds);
  const names = new Map(
    (myRoles.data?.roles ?? []).map((r) => [r.organization_id ?? "", r.organization_name ?? ""])
  );

  if (myRoles.isError) {
    return (
      <QueryState isError error={myRoles.error} onRetry={() => myRoles.refetch()}>
        {null}
      </QueryState>
    );
  }
  if (myRoles.isLoading || incoming.isLoading) {
    return (
      <div role="status" className="space-y-3">
        <span className="sr-only">Đang tìm yêu cầu đang chờ</span>
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (incoming.transfers.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="Không có yêu cầu nào đang chờ bạn"
        description="Yêu cầu chuyển quyền hết hạn sau 15 phút. Nếu bạn vừa nhận email, hãy nhờ Chủ tổ chức kiểm tra lại yêu cầu."
      />
    );
  }
  return (
    <ul
      className="divide-y divide-border border-y border-border"
      aria-label="Yêu cầu đang chờ bạn xác nhận"
    >
      {incoming.transfers.map((t) => (
        <li
          key={t.organization_id}
          className="flex flex-wrap items-center justify-between gap-3 py-4"
        >
          <p className="text-sm text-foreground">
            <strong>{transferUserName(t.from)}</strong> muốn chuyển quyền sở hữu{" "}
            <strong>{names.get(t.organization_id)?.trim() || "tổ chức"}</strong> cho bạn.
          </p>
          <Button asChild size="sm">
            <Link href={acceptOwnershipPath(t.organization_id)}>Nhập mã xác nhận</Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}

type Result =
  | { kind: "accepted"; outcome: AcceptOwnershipOutcome }
  | { kind: "declined" }
  | { kind: "terminal"; message: string };

function AcceptForOrg({ orgId }: { orgId: string }) {
  const selfId = useAuthStore((s) => s.user?.id) ?? "";
  const transfer = useOwnershipTransfer(orgId);
  const orgName = useOrgName(orgId);
  const [result, setResult] = useState<Result | null>(null);

  if (result) return <ResultView result={result} orgName={orgName} />;

  return (
    <QueryState
      // Chưa biết mình là ai thì chưa so được người nhận: tiếp tục chờ thay vì báo nhầm "dành cho người khác".
      isLoading={transfer.isLoading || (!!transfer.data && !selfId)}
      isError={transfer.isError}
      error={
        transfer.isError ? describeOwnershipTransferError(transfer.error, "target") : undefined
      }
      hasData={transfer.data !== undefined}
      onRetry={() => transfer.refetch()}
      loadingFallback={<Skeleton className="h-32 w-full" />}
    >
      {transfer.data === null ? (
        <EmptyState
          icon={Inbox}
          title="Không có yêu cầu nào đang chờ"
          description="Yêu cầu có thể đã hết hạn, bị huỷ hoặc được thay bằng yêu cầu mới. Hãy nhờ Chủ tổ chức gửi lại."
        />
      ) : transfer.data && selfId && transfer.data.to.id !== selfId ? (
        <EmptyState
          icon={ShieldAlert}
          title="Yêu cầu này dành cho người khác"
          description={`Yêu cầu đang chờ ${transferUserName(transfer.data.to)} xác nhận. Người nhận cần đăng nhập tài khoản của họ để nhập mã.`}
        />
      ) : transfer.data && selfId ? (
        <AcceptForm orgId={orgId} orgName={orgName} transfer={transfer.data} onResult={setResult} />
      ) : null}
    </QueryState>
  );
}

function AcceptForm({
  orgId,
  orgName,
  transfer,
  onResult,
}: {
  orgId: string;
  orgName: string;
  transfer: OwnershipTransfer;
  onResult: (result: Result) => void;
}) {
  const accept = useAcceptOwnershipTransfer(orgId);
  const decline = useCancelOwnershipTransfer(orgId);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  const expiry = formatTransferExpiry(transfer.expires_at);
  const busy = accept.isPending || decline.isPending;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otp.trim();
    if (busy) return;
    if (!new RegExp(`^\\d{${OWNERSHIP_TRANSFER_OTP_LENGTH}}$`).test(code)) {
      setOtpError(`Mã xác nhận gồm đúng ${OWNERSHIP_TRANSFER_OTP_LENGTH} chữ số.`);
      otpRef.current?.focus();
      return;
    }
    setOtpError(null);
    setFormError(null);
    try {
      const outcome = await accept.mutateAsync(code);
      // Không để mã nằm lại trong biến của mutation.
      accept.reset();
      onResult({ kind: "accepted", outcome });
    } catch (error) {
      accept.reset();
      const message = describeOwnershipTransferError(error, "target");
      if (isTerminalError(error)) {
        onResult({ kind: "terminal", message });
        return;
      }
      if (error instanceof ApiError && OTP_FIELD_CODES.has(error.code)) setOtpError(message);
      else setFormError(message);
      otpRef.current?.focus();
    }
  };

  const runDecline = async () => {
    setDeclineError(null);
    try {
      await decline.mutateAsync();
      setDeclineOpen(false);
      onResult({ kind: "declined" });
    } catch (error) {
      const message = describeOwnershipTransferError(error, "target");
      if (isTerminalError(error)) {
        setDeclineOpen(false);
        onResult({ kind: "terminal", message });
      } else setDeclineError(message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-sm text-foreground">
        <p>
          <strong>{transferUserName(transfer.from)}</strong> muốn chuyển quyền sở hữu{" "}
          <strong>{orgName}</strong> cho bạn
          {expiry ? <> (hết hạn lúc {expiry})</> : null}.
        </p>
        <p className="text-muted-foreground">
          Khi nhận, bạn trở thành Chủ tổ chức: chịu trách nhiệm toàn bộ tổ chức, kể cả phí sàn và
          thành viên. Người chuyển sẽ {KEEP_AS_LABELS[transfer.keep_as].toLowerCase()}.
        </p>
      </div>

      <form
        method="post"
        onSubmit={submit}
        noValidate
        className="max-w-sm space-y-4"
        aria-label="Xác nhận nhận quyền sở hữu"
        aria-busy={accept.isPending || undefined}
      >
        <Input
          ref={otpRef}
          label="Mã xác nhận"
          name="otp"
          value={otp}
          onChange={(e) => {
            setOtp(e.target.value.replace(/\D/g, "").slice(0, OWNERSHIP_TRANSFER_OTP_LENGTH));
            setOtpError(null);
            setFormError(null);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={OWNERSHIP_TRANSFER_OTP_LENGTH}
          helperText={`Mã gồm ${OWNERSHIP_TRANSFER_OTP_LENGTH} chữ số, gửi tới email của bạn. Nhập sai 5 lần thì yêu cầu bị huỷ.`}
          error={otpError ?? undefined}
          className="font-mono tracking-[0.4em]"
          // readOnly thay vì disabled: ô giữ focus trong lúc gửi, người dùng bàn phím/trình đọc màn hình không bị mất chỗ.
          readOnly={busy}
        />
        {formError && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {formError}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy} isLoading={accept.isPending}>
            Nhận quyền sở hữu
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setDeclineError(null);
              setDeclineOpen(true);
            }}
          >
            Từ chối
          </Button>
        </div>
      </form>

      <Dialog
        open={declineOpen}
        onOpenChange={(open) => !open && !decline.isPending && setDeclineOpen(false)}
      >
        <DialogContent>
          <DialogTitle>Từ chối nhận quyền sở hữu?</DialogTitle>
          <DialogDescription>
            Yêu cầu sẽ bị huỷ và mã trong email hết hiệu lực. {transferUserName(transfer.from)} vẫn
            là Chủ tổ chức.
          </DialogDescription>
          {declineError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {declineError}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={decline.isPending}
              onClick={() => setDeclineOpen(false)}
            >
              Quay lại
            </Button>
            <Button
              variant="destructive"
              disabled={decline.isPending}
              isLoading={decline.isPending}
              onClick={runDecline}
            >
              Từ chối
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResultView({ result, orgName }: { result: Result; orgName: string }) {
  const switched = result.kind === "accepted" && result.outcome === "switched";
  useEffect(() => {
    if (!switched) return;
    // Tải lại trang (không router.push): khung /org phải dựng lại với vai và quyền mới, như useSwitchRole.
    window.location.href = "/org";
  }, [switched]);

  if (result.kind === "terminal") {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Không thể nhận quyền sở hữu"
        description={result.message}
      />
    );
  }
  if (result.kind === "declined") {
    return (
      <div role="status">
        <EmptyState
          icon={Inbox}
          title="Đã từ chối yêu cầu"
          description="Chủ tổ chức sẽ thấy yêu cầu không còn chờ."
        />
      </div>
    );
  }
  if (result.outcome === "switched") {
    return (
      <div role="status">
        <EmptyState
          icon={CheckCircle2}
          title={`Bạn đã là Chủ tổ chức của ${orgName}`}
          description="Đang chuyển tới khu quản lý tổ chức…"
        />
      </div>
    );
  }
  const needsLogin = result.outcome === "needs-login";
  return (
    <div role="status">
      <EmptyState
        icon={Building2}
        title={`Bạn đã là Chủ tổ chức của ${orgName}`}
        description={
          needsLogin
            ? "Phiên đăng nhập cần làm mới. Hãy đăng nhập lại rồi chọn vai Chủ tổ chức."
            : "Hãy chọn vai Chủ tổ chức của tổ chức này để vào khu quản lý."
        }
        action={
          <Button asChild>
            <Link href={needsLogin ? "/login?redirect=%2Forg" : "/login/role"}>
              {needsLogin ? "Đăng nhập lại" : "Chọn vai trò"}
            </Link>
          </Button>
        }
      />
    </div>
  );
}
