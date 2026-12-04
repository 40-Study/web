"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Copy } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/queries/use-auth";
import { useOrgMembers } from "@/hooks/queries/use-org-area";
import {
  useCancelOwnershipTransfer,
  useOwnershipTransfer,
  useRequestOwnershipTransfer,
} from "@/hooks/queries/use-org-settings";
import {
  KEEP_AS_DESCRIPTIONS,
  KEEP_AS_LABELS,
  OWNERSHIP_TRANSFER_OTP_LENGTH,
  PASSWORD_ERROR_CODES,
  acceptOwnershipPath,
  describeOwnershipTransferError,
  formatTransferExpiry,
  transferUserName,
} from "@/lib/org-ownership-transfer";
import { useAuthStore } from "@/stores/auth.store";
import type { OrgMember } from "@/services/organization.service";
import type {
  OwnershipTransfer,
  OwnershipTransferKeepAs,
} from "@/services/org-ownership-transfer.service";

/**
 * Phần "Chuyển quyền sở hữu" (chỉ hiện khi vai đang dùng là Chủ tổ chức): chọn thành viên nhận, chọn giữ vai Quản trị
 * tổ chức hay rời vai quản trị, xác nhận (nhập lại mật khẩu nếu tài khoản có mật khẩu). Người nhận xác nhận bằng mã gửi
 * tới email của họ ở trang /ownership-transfer/accept. Có yêu cầu đang chờ thì hiện yêu cầu đó kèm nút huỷ.
 */
export function OwnershipTransferSection({ orgId }: { orgId: string }) {
  const transfer = useOwnershipTransfer(orgId);
  return (
    <section aria-labelledby="ownership-heading" className="space-y-4 border-t border-border pt-8">
      <div>
        <h3 id="ownership-heading" className="text-lg font-semibold text-foreground">
          Chuyển quyền sở hữu
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Chuyển vai Chủ tổ chức cho một thành viên. Người nhận phải nhập mã xác nhận gửi tới email
          của họ trong 15 phút.
        </p>
      </div>
      <QueryState
        isLoading={transfer.isLoading}
        isError={transfer.isError}
        error={
          transfer.isError ? describeOwnershipTransferError(transfer.error, "owner") : undefined
        }
        hasData={transfer.data !== undefined}
        onRetry={() => transfer.refetch()}
        loadingFallback={<Skeleton className="h-24 w-full" />}
      >
        {transfer.data ? (
          <PendingTransfer orgId={orgId} transfer={transfer.data} />
        ) : (
          <TransferForm orgId={orgId} />
        )}
      </QueryState>
    </section>
  );
}

function PendingTransfer({ orgId, transfer }: { orgId: string; transfer: OwnershipTransfer }) {
  const cancel = useCancelOwnershipTransfer(orgId);
  const [error, setError] = useState<string | null>(null);
  const expiry = formatTransferExpiry(transfer.expires_at);
  return (
    <div className="space-y-3" aria-live="polite">
      <p className="text-sm text-foreground">
        Đang chờ <strong>{transferUserName(transfer.to)}</strong> xác nhận nhận quyền sở hữu
        {expiry ? <> (hết hạn lúc {expiry})</> : null}. Sau khi chuyển:{" "}
        {KEEP_AS_LABELS[transfer.keep_as].toLowerCase()}.
      </p>
      <p className="text-sm text-muted-foreground">
        Người nhận mở liên kết trong email rồi nhập mã xác nhận. Nếu họ không thấy email, bạn có thể
        gửi họ liên kết này. Muốn chọn người khác thì huỷ yêu cầu này trước.
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <CopyAcceptLinkButton orgId={orgId} />
        <Button
          variant="outline"
          isLoading={cancel.isPending}
          disabled={cancel.isPending}
          onClick={async () => {
            setError(null);
            try {
              await cancel.mutateAsync();
            } catch (e) {
              setError(describeOwnershipTransferError(e, "owner"));
            }
          }}
        >
          Huỷ yêu cầu
        </Button>
      </div>
    </div>
  );
}

/** Sao chép liên kết đầy đủ tới trang người nhận nhập mã (cùng liên kết có trong email). */
function CopyAcceptLinkButton({ orgId }: { orgId: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <>
      <Button
        variant="outline"
        onClick={async () => {
          const url = `${window.location.origin}${acceptOwnershipPath(orgId)}`;
          try {
            await navigator.clipboard.writeText(url);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        <Copy className="h-4 w-4" aria-hidden="true" />
        Sao chép liên kết cho người nhận
      </Button>
      <span role="status" className="text-sm text-muted-foreground">
        {state === "copied"
          ? "Đã sao chép liên kết."
          : state === "failed"
            ? "Không sao chép được. Hãy nhờ người nhận mở liên kết trong email."
            : ""}
      </span>
    </>
  );
}

/** Thành viên nhận được: không phải chính mình, chưa là Chủ tổ chức. */
function eligibleMembers(members: OrgMember[], selfId: string): OrgMember[] {
  return members.filter(
    (m) => m.user_id !== selfId && !m.roles.some((r) => r.toUpperCase() === "ORG_OWNER")
  );
}

function TransferForm({ orgId }: { orgId: string }) {
  const selfId = useAuthStore((s) => s.user?.id) ?? "";
  const membersQuery = useOrgMembers(orgId);
  const me = useMe();
  const candidates = useMemo(
    () => eligibleMembers(membersQuery.data ?? [], selfId),
    [membersQuery.data, selfId]
  );
  const [targetId, setTargetId] = useState("");
  const [keepAs, setKeepAs] = useState<OwnershipTransferKeepAs>("ORG_ADMIN");
  const [targetError, setTargetError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const target = candidates.find((m) => m.user_id === targetId);
  const radioId = useId();

  return (
    <QueryState
      isLoading={membersQuery.isLoading}
      isError={membersQuery.isError}
      error={membersQuery.error}
      hasData={membersQuery.data !== undefined}
      isEmpty={candidates.length === 0}
      emptyTitle="Chưa có thành viên nào để nhận quyền"
      emptyDescription="Thêm người vào tổ chức ở trang Thành viên trước, rồi quay lại để chuyển quyền sở hữu."
      onRetry={() => membersQuery.refetch()}
    >
      <form
        method="post"
        noValidate
        aria-label="Chuyển quyền sở hữu"
        className="max-w-2xl space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!target) {
            setTargetError("Hãy chọn người nhận quyền sở hữu.");
            return;
          }
          setConfirmOpen(true);
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="ownership-target" className="block">
            Người nhận
          </Label>
          <Select
            value={targetId}
            onValueChange={(value) => {
              setTargetId(value);
              setTargetError(null);
            }}
          >
            <SelectTrigger
              id="ownership-target"
              className="sm:w-96"
              aria-invalid={targetError ? true : undefined}
              aria-describedby={targetError ? "ownership-target-error" : undefined}
            >
              <SelectValue placeholder="Chọn thành viên" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((m) => (
                <SelectItem key={m.user_id} value={m.user_id}>
                  {m.email ? `${m.name} (${m.email})` : m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {targetError && (
            <p
              id="ownership-target-error"
              role="alert"
              className="text-sm text-red-600 dark:text-red-400"
            >
              {targetError}
            </p>
          )}
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-foreground">Sau khi chuyển, bạn sẽ</legend>
          <RadioGroup value={keepAs} onValueChange={(v) => setKeepAs(v as OwnershipTransferKeepAs)}>
            {(["ORG_ADMIN", "none"] as const).map((value) => (
              <div key={value} className="flex items-start gap-3">
                <RadioGroupItem
                  id={`${radioId}-${value}`}
                  value={value}
                  className="mt-0.5"
                  aria-describedby={`${radioId}-${value}-desc`}
                />
                <div>
                  <Label htmlFor={`${radioId}-${value}`}>{KEEP_AS_LABELS[value]}</Label>
                  <p id={`${radioId}-${value}-desc`} className="mt-1 text-sm text-muted-foreground">
                    {KEEP_AS_DESCRIPTIONS[value]}
                  </p>
                </div>
              </div>
            ))}
          </RadioGroup>
        </fieldset>

        <Button type="submit" variant="destructive">
          Chuyển quyền sở hữu
        </Button>
      </form>

      {target && (
        <ConfirmTransferDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          orgId={orgId}
          target={target}
          keepAs={keepAs}
          needsPassword={me.data?.has_password === true}
          meLoading={me.isLoading}
          onDone={() => setTargetId("")}
        />
      )}
    </QueryState>
  );
}

/** Lỗi bước nhập mã của người chuyển (tài khoản OAuth): hiện tại ô mã. */
const INITIATOR_OTP_FIELD_CODES = new Set([
  "ERR_INVALID_OTP",
  "ERR_VALIDATION",
  "ERR_OTP_EXPIRED",
  "ERR_OTP_TOO_MANY_ATTEMPTS",
]);
/** Mã không còn dùng được: xoá ô để người dùng gửi lại mã. */
const INITIATOR_OTP_RESTART_CODES = new Set(["ERR_OTP_EXPIRED", "ERR_OTP_TOO_MANY_ATTEMPTS"]);
const INITIATOR_OTP_SENT_DEFAULT =
  "Đã gửi mã xác nhận tới email của bạn. Nhập mã để gửi yêu cầu chuyển quyền sở hữu.";

/**
 * Hộp xác nhận chuyển quyền. Tài khoản có mật khẩu: nhập lại mật khẩu rồi gửi một lần. Tài khoản OAuth (không có mật
 * khẩu): bước 1 "Gửi mã xác nhận" (202 INITIATOR_OTP_SENT, mã tới email người chuyển), bước 2 nhập mã rồi gửi lại cùng
 * người nhận + keep_as. Mật khẩu/mã không nằm lại trong MutationCache (gcTime 0 + reset()).
 */
function ConfirmTransferDialog({
  open,
  onOpenChange,
  orgId,
  target,
  keepAs,
  needsPassword: accountHasPassword,
  meLoading,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  target: OrgMember;
  keepAs: OwnershipTransferKeepAs;
  needsPassword: boolean;
  meLoading: boolean;
  onDone: () => void;
}) {
  const request = useRequestOwnershipTransfer(orgId);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Backend đòi mật khẩu (400 ERR_PASSWORD_REQUIRED) dù /auth/me báo không có: hiện ô mật khẩu từ đó.
  const [passwordDemanded, setPasswordDemanded] = useState(false);
  const needsPassword = accountHasPassword || passwordDemanded;
  const [step, setStep] = useState<"confirm" | "otp">("confirm");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const busy = request.isPending;

  const resetAll = () => {
    setPassword("");
    setPasswordError(null);
    setError(null);
    setStep("confirm");
    setOtp("");
    setOtpError(null);
    setNotice(null);
    request.reset();
  };

  const close = () => {
    if (busy) return;
    onOpenChange(false);
    resetAll();
  };

  const finish = () => {
    onOpenChange(false);
    resetAll();
    onDone();
  };

  const send = async (extra: { password?: string; initiator_otp?: string }) => {
    try {
      return await request.mutateAsync({
        target_user_id: target.user_id,
        keep_as: keepAs,
        ...extra,
      });
    } finally {
      // Không để mật khẩu/mã nằm lại trong biến của mutation.
      request.reset();
    }
  };

  /** Bước 1 của tài khoản OAuth (cũng là "Gửi lại mã"): xin mã gửi tới email người chuyển. */
  const requestInitiatorOtp = async (isResend: boolean) => {
    setError(null);
    setOtpError(null);
    try {
      const result = await send({});
      if (result.kind === "created") {
        finish();
        return;
      }
      setOtp("");
      setStep("otp");
      setNotice(
        isResend
          ? "Đã gửi mã mới tới email của bạn. Mã cũ không còn dùng được."
          : result.message || INITIATOR_OTP_SENT_DEFAULT
      );
      window.setTimeout(() => otpRef.current?.focus(), 0);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (code === "ERR_PASSWORD_REQUIRED") {
        setPasswordDemanded(true);
        setStep("confirm");
        setPasswordError(describeOwnershipTransferError(err, "owner"));
        return;
      }
      setError(describeOwnershipTransferError(err, "owner"));
    }
  };

  const submitWithPassword = async () => {
    setError(null);
    setPasswordError(null);
    if (!password) {
      setPasswordError("Hãy nhập mật khẩu của bạn để xác nhận.");
      return;
    }
    try {
      await send({ password });
      finish();
    } catch (err) {
      const message = describeOwnershipTransferError(err, "owner");
      const code = (err as { code?: string })?.code ?? "";
      if (PASSWORD_ERROR_CODES.has(code)) setPasswordError(message);
      else setError(message);
    }
  };

  const submitInitiatorOtp = async () => {
    setError(null);
    const code = otp.trim();
    if (!new RegExp(`^\\d{${OWNERSHIP_TRANSFER_OTP_LENGTH}}$`).test(code)) {
      setOtpError(`Mã xác nhận gồm đúng ${OWNERSHIP_TRANSFER_OTP_LENGTH} chữ số.`);
      otpRef.current?.focus();
      return;
    }
    setOtpError(null);
    try {
      await send({ initiator_otp: code });
      finish();
    } catch (err) {
      const message = describeOwnershipTransferError(err, "owner");
      const errCode = (err as { code?: string })?.code ?? "";
      if (INITIATOR_OTP_FIELD_CODES.has(errCode)) {
        if (INITIATOR_OTP_RESTART_CODES.has(errCode)) setOtp("");
        setOtpError(message);
      } else setError(message);
      otpRef.current?.focus();
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (needsPassword) void submitWithPassword();
    else if (step === "otp") void submitInitiatorOtp();
    else void requestInitiatorOtp(false);
  };

  const otpStep = !needsPassword && step === "otp";

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent>
        <form
          method="post"
          onSubmit={submit}
          noValidate
          className="space-y-4"
          aria-busy={busy || undefined}
        >
          <DialogTitle>Chuyển quyền sở hữu cho {target.name}?</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p className="font-medium text-red-700 dark:text-red-400">
                Thao tác này không thể hoàn tác. Khi {target.name} nhập mã xác nhận, họ trở thành
                Chủ tổ chức và bạn mất quyền chủ. Chỉ Chủ tổ chức mới có thể chuyển quyền lại cho
                bạn.
              </p>
              <p>
                Sau khi chuyển: {KEEP_AS_LABELS[keepAs].toLowerCase()}.{" "}
                {KEEP_AS_DESCRIPTIONS[keepAs]}
              </p>
              <p>Mã xác nhận được gửi tới email của {target.name} và hết hạn sau 15 phút.</p>
              <p>
                Mỗi lần gửi đều được tính, kể cả lần bị lỗi và lần xin mã xác nhận: tối đa 3 lần cho
                mỗi tổ chức và 5 lần cho tài khoản của bạn trong 15 phút.
                {!needsPassword
                  ? " Tài khoản đăng nhập bằng Google/Facebook dùng 2 lần cho mỗi lần chuyển quyền (xin mã và gửi yêu cầu)."
                  : null}
              </p>
            </div>
          </DialogDescription>
          {needsPassword && (
            <Input
              type="password"
              label="Mật khẩu của bạn"
              name="password"
              autoComplete="current-password"
              maxLength={128}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setPasswordError(null);
              }}
              error={passwordError ?? undefined}
            />
          )}
          {otpStep && (
            <div className="space-y-3">
              {notice && (
                <p role="status" className="text-sm text-foreground">
                  {notice}
                </p>
              )}
              <Input
                ref={otpRef}
                label="Mã xác nhận gửi tới email của bạn"
                name="initiator_otp"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, OWNERSHIP_TRANSFER_OTP_LENGTH));
                  setOtpError(null);
                }}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={OWNERSHIP_TRANSFER_OTP_LENGTH}
                helperText={`Mã gồm ${OWNERSHIP_TRANSFER_OTP_LENGTH} chữ số.`}
                error={otpError ?? undefined}
                className="font-mono tracking-[0.4em]"
                // readOnly thay vì disabled: ô giữ focus trong lúc gửi.
                readOnly={busy}
              />
              <Button
                type="button"
                variant="link"
                className="h-auto px-0"
                disabled={busy}
                onClick={() => void requestInitiatorOtp(true)}
              >
                Gửi lại mã
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Huỷ
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={busy || meLoading}
              isLoading={busy}
            >
              {needsPassword || otpStep ? "Gửi yêu cầu chuyển quyền" : "Gửi mã xác nhận"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
