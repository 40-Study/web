"use client";

/**
 * Thao tác dùng chung của "Việc cần làm" (A1) và chi tiết bài (A3): nhắc nộp, cho 0 điểm (có hoàn tác), chốt điểm hàng
 * loạt (luôn xem trước rồi mới xác nhận), gia hạn chung, duyệt / từ chối gia hạn riêng.
 *
 * Kết quả mỗi thao tác được nói qua toast VÀ một dòng `role="status"` cạnh nút (trình đọc màn hình nghe được, toast tự
 * biến mất còn dòng này thì không). Thao tác xoá-dữ-liệu (cho 0 điểm) luôn có hộp xác nhận.
 */

import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { getErrorMessage } from "@/lib/error-messages";
import { formatScoreOutOf } from "@/lib/format-score-vi";
import {
  useDecideExtension,
  useExtendAssignment,
  useFinalizeAssignmentGrades,
  usePublishDraft,
  useRegradeAssignment,
  useRemindAssignment,
  useUndoZeroGradesNow,
  useZeroGrades,
} from "@/hooks/queries/use-assignment-manage";
import type { AssignmentKind, FinalizeMode, FinalizeResult, RemindResult, ZeroGradesResult } from "@/services/assignment-manage.service";
import {
  cooldownUntil,
  errorCode,
  formatMachineScore,
  formatShortDateTime,
  fromDateTimeLocalValue,
  skipReasonLabel,
  toDateTimeLocalValue,
} from "./assignment-manage-format";

// ─── Dòng trạng thái (aria-live) ───────────────────────────────────────────

/** Luôn có trong DOM (rỗng khi chưa có gì) để trình đọc màn hình đọc được khi nội dung đổi. */
export function ActionStatus({ message, children }: { message?: string | null; children?: React.ReactNode }) {
  return (
    <p role="status" aria-live="polite" className={message ? "text-sm text-muted-foreground" : "sr-only"}>
      {message}
      {message && children}
    </p>
  );
}

// ─── Nhắc nộp ──────────────────────────────────────────────────────────────

export function describeRemindResult(result: RemindResult): string {
  const reminded = result.reminded.length;
  const cooldown = result.skipped.filter((s) => s.reason === "cooldown");
  const parts = [reminded > 0 ? `Đã nhắc ${reminded} học viên.` : "Chưa nhắc thêm ai."];
  if (cooldown.length > 0) {
    const next = cooldown
      .map((s) => s.next_allowed_at)
      .filter((v): v is string => !!v)
      .sort()[0];
    parts.push(
      `${cooldown.length} học viên vừa được nhắc trong ${result.cooldown_hours} giờ qua${next ? `, nhắc lại được từ ${formatShortDateTime(next)}` : ""}.`
    );
  }
  return parts.join(" ");
}

export function remindErrorMessage(error: unknown): string {
  if (errorCode(error) === "REMINDER_COOLDOWN") {
    const next = cooldownUntil(error);
    return next
      ? `Đã nhắc trong 24 giờ qua. Nhắc lại được từ ${formatShortDateTime(next)}.`
      : getErrorMessage(error);
  }
  return getErrorMessage(error, "Không gửi được lời nhắc");
}

interface RemindActionProps {
  assignmentId: string;
  /** Rỗng/không có = mọi học viên chưa nộp. */
  studentIds?: string[];
  label: string;
  /** Tên dài cho trình đọc màn hình khi nhãn ngắn ("Nhắc nộp") lặp lại trên nhiều dòng. */
  ariaLabel?: string;
  variant?: "outline" | "default" | "ghost";
  disabled?: boolean;
  onDone?: (message: string) => void;
}

/** Nút "Nhắc nộp": chỉ gửi học viên (không gửi phụ huynh), mỗi học viên tối đa 1 lần / 24 giờ / bài. */
export function RemindAction({ assignmentId, studentIds, label, ariaLabel, variant = "outline", disabled, onDone }: RemindActionProps) {
  const remind = useRemindAssignment();
  const [status, setStatus] = useState<string | null>(null);
  const report = (message: string) => {
    setStatus(message);
    onDone?.(message);
  };
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        size="sm"
        variant={variant}
        aria-label={ariaLabel}
        disabled={disabled || remind.isPending}
        isLoading={remind.isPending}
        onClick={() =>
          remind.mutate(
            { assignmentId, studentIds },
            {
              onSuccess: (result) => {
                const message = describeRemindResult(result);
                toast.success(message);
                report(message);
              },
              onError: (error) => {
                const message = remindErrorMessage(error);
                toast.error(message);
                report(message);
              },
            }
          )
        }
      >
        {label}
      </Button>
      {!onDone && <ActionStatus message={status} />}
    </span>
  );
}

// ─── Cho 0 điểm + hoàn tác ─────────────────────────────────────────────────

interface ZeroGradesActionProps {
  assignmentId: string;
  assignmentTitle: string;
  studentIds?: string[];
  /** Số học viên sẽ bị cho 0 (để nói rõ trong hộp xác nhận); không biết thì nói "mọi học viên chưa nộp". */
  count?: number;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function ZeroGradesAction({
  assignmentId,
  assignmentTitle,
  studentIds,
  count,
  label = "Cho 0 điểm",
  ariaLabel,
  disabled,
}: ZeroGradesActionProps) {
  const zero = useZeroGrades();
  const undoNow = useUndoZeroGradesNow();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [undoIds, setUndoIds] = useState<string[]>([]);
  const [undoing, setUndoing] = useState(false);
  // Component có thể đã gỡ khi người dùng bấm "Hoàn tác" trong toast: chỉ cập nhật state khi còn gắn.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runUndo = (ids: string[]) => {
    setUndoing(true);
    const pending = undoNow(assignmentId, ids);
    toast.promise(pending, {
      loading: "Đang hoàn tác điểm 0…",
      success: (r) => describeUndoResult(r),
      error: (error) => getErrorMessage(error, "Không hoàn tác được điểm 0"),
    });
    pending
      .then((r) => {
        if (!mountedRef.current) return;
        setStatus(describeUndoResult(r));
        setUndoIds([]);
      })
      .catch((error) => {
        if (mountedRef.current) setStatus(getErrorMessage(error, "Không hoàn tác được điểm 0"));
      })
      .finally(() => {
        if (mountedRef.current) setUndoing(false);
      });
  };

  const confirm = () =>
    zero.mutate(
      { assignmentId, studentIds },
      {
        onSuccess: (result) => {
          setOpen(false);
          const affected = result.affected.length;
          const skipped = result.skipped.length;
          const message =
            `Đã cho 0 điểm ${affected} học viên (chưa chốt).` +
            (skipped > 0 ? ` Bỏ qua ${skipped}: ${summarizeSkips(result.skipped)}.` : "") +
            (affected > 0 ? " Có thể hoàn tác ở tab “Chưa nộp” của bài tới khi chốt điểm." : "");
          setStatus(message);
          setUndoIds(result.affected);
          if (affected > 0) {
            toast.success(message, {
              duration: UNDO_TOAST_MS,
              action: { label: "Hoàn tác", onClick: () => runUndo(result.affected) },
            });
          } else {
            toast.info(message);
          }
        },
        onError: (error) => {
          setOpen(false);
          const message = getErrorMessage(error, "Không cho 0 điểm được");
          toast.error(message);
          setStatus(message);
        },
      }
    );

  const who = count !== undefined ? `${count} học viên chưa nộp` : "Mọi học viên chưa nộp";
  return (
    <span className="inline-flex flex-col gap-1">
      <Button size="sm" variant="destructiveGhost" aria-label={ariaLabel} disabled={disabled || zero.isPending} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ActionStatus message={status}>
        {undoIds.length > 0 && (
          <Button size="sm" variant="link" className="ml-1 h-auto p-0" onClick={() => runUndo(undoIds)} disabled={undoing}>
            Hoàn tác
          </Button>
        )}
      </ActionStatus>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => !zero.isPending && setOpen(next)}
        title="Cho 0 điểm?"
        description={`${who} của “${assignmentTitle}” sẽ nhận điểm 0 trong sổ điểm (chưa chốt). Học viên có gia hạn riêng còn hiệu lực được bỏ qua. Bài còn trong thời gian nộp muộn thì chưa cho 0 được (đóng nhận bài ở tab Cài đặt trước). Bạn có thể hoàn tác tới khi chốt điểm.`}
        confirmLabel="Cho 0 điểm"
        destructive
        pending={zero.isPending}
        onConfirm={confirm}
      />
    </span>
  );
}

const UNDO_TOAST_MS = 10_000;

/** "Đã hoàn tác điểm 0 của 2 học viên. Bỏ qua 1: điểm đã chốt." */
export function describeUndoResult(result: ZeroGradesResult): string {
  const skipped = result.skipped.length;
  return (
    `Đã hoàn tác điểm 0 của ${result.affected.length} học viên.` + (skipped > 0 ? ` Bỏ qua ${skipped}: ${summarizeSkips(result.skipped)}.` : "")
  );
}

export function summarizeSkips(skipped: { reason: string }[]): string {
  const counts = new Map<string, number>();
  for (const s of skipped) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1);
  return Array.from(counts, ([reason, n]) => `${n} ${skipReasonLabel(reason)}`).join(", ");
}

// ─── Chốt điểm hàng loạt (xem trước → xác nhận) ────────────────────────────

const FINALIZE_ACTION_LABEL: Record<FinalizeResult["items"][number]["action"], string> = {
  create: "Tạo điểm mới",
  keep_manual: "Giữ điểm đã nhập tay",
  replace_auto_zero: "Thay điểm 0 tự động",
};

interface FinalizeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignmentId: string;
  assignmentTitle: string;
  studentIds?: string[];
  /** Bài tự luận không có điểm máy chấm: cột "Máy chấm" hiện "—" thay vì 0. */
  kind?: AssignmentKind;
  onDone?: (message: string) => void;
}

/** Luôn gọi `dry_run: true` trước để xem ai được chốt, điểm bao nhiêu; chỉ ghi khi giảng viên bấm xác nhận. */
export function FinalizeDialog({ open, onOpenChange, assignmentId, assignmentTitle, studentIds, kind, onDone }: FinalizeDialogProps) {
  const preview = useFinalizeAssignmentGrades();
  const commit = useFinalizeAssignmentGrades();
  const [mode, setMode] = useState<FinalizeMode>("accepted");
  const [result, setResult] = useState<FinalizeResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const modeId = useId();
  const studentKey = (studentIds ?? []).join(",");

  const { mutate: runPreview } = preview;
  useEffect(() => {
    if (!open) {
      setResult(null);
      setPreviewError(null);
      return;
    }
    setResult(null);
    setPreviewError(null);
    runPreview(
      { assignmentId, mode, studentIds: studentKey ? studentKey.split(",") : undefined, dryRun: true },
      {
        onSuccess: (r) => setResult(r),
        onError: (error) => setPreviewError(getErrorMessage(error, "Không xem trước được danh sách chốt điểm")),
      }
    );
  }, [open, mode, assignmentId, studentKey, runPreview]);

  const confirm = () =>
    commit.mutate(
      // Chốt đúng những học viên vừa xem trước (dữ liệu có thể đổi giữa hai lần gọi).
      { assignmentId, mode, studentIds: (result?.items ?? []).map((i) => i.student_id), dryRun: false },
      {
        onSuccess: (r) => {
          const message =
            `Đã chốt điểm ${r.finalized} học viên của “${assignmentTitle}”.` +
            (r.skipped.length > 0 ? ` Bỏ qua ${r.skipped.length}: ${summarizeSkips(r.skipped)}.` : "");
          toast.success(message);
          onDone?.(message);
          onOpenChange(false);
        },
        onError: (error) => toast.error(getErrorMessage(error, "Không chốt được điểm")),
      }
    );

  const items = result?.items ?? [];
  return (
    <Dialog open={open} onOpenChange={(next) => !commit.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Chốt điểm hàng loạt</DialogTitle>
          <DialogDescription>
            {assignmentTitle}. Xem trước danh sách bên dưới, chưa có gì được ghi cho tới khi bạn bấm xác nhận.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Chốt những bài nào</legend>
          <RadioGroup value={mode} onValueChange={(v) => setMode(v as FinalizeMode)} className="gap-2">
            <div className="flex items-center gap-2">
              <RadioGroupItem value="accepted" id={`${modeId}-accepted`} />
              <Label htmlFor={`${modeId}-accepted`} className="font-normal">
                Chỉ bài đạt hết test (Accepted)
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="auto_graded" id={`${modeId}-auto`} />
              <Label htmlFor={`${modeId}-auto`} className="font-normal">
                Mọi bài đã có điểm máy chấm
              </Label>
            </div>
          </RadioGroup>
        </fieldset>

        <div aria-live="polite" aria-busy={preview.isPending} className="max-h-80 overflow-y-auto">
          {preview.isPending && <p className="py-4 text-sm text-muted-foreground">Đang xem trước…</p>}
          {previewError && (
            <p role="alert" className="py-4 text-sm text-destructive">
              {previewError}
            </p>
          )}
          {result && (
            <>
              <p className="mb-2 text-sm">
                Sẽ chốt <strong>{items.length}</strong> học viên
                {result.skipped.length > 0 && <> · bỏ qua {result.skipped.length} ({summarizeSkips(result.skipped)})</>}.
              </p>
              {items.length > 0 && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Học viên</TableHead>
                      <TableHead className="text-right">Máy chấm (thang 10)</TableHead>
                      <TableHead className="text-right">Điểm chốt</TableHead>
                      <TableHead>Ghi chú</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.student_id}>
                        <TableCell>{item.student_name}</TableCell>
                        <TableCell className="text-right tabular-nums">{kind === "essay" ? "—" : formatMachineScore(item.auto_score)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatScoreOutOf(item.score, item.max_score)}</TableCell>
                        <TableCell className="text-muted-foreground">{FINALIZE_ACTION_LABEL[item.action] ?? item.action}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={commit.isPending}>
            Huỷ
          </Button>
          <Button onClick={confirm} disabled={!result || items.length === 0 || preview.isPending} isLoading={commit.isPending}>
            {`Chốt điểm ${items.length} học viên`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Gia hạn chung ─────────────────────────────────────────────────────────

const EXTEND_FIELD_ERRORS = new Set(["ERR_DUE_DATE_IN_PAST", "EXTEND_NOT_LATER", "ERR_INVALID_TIME_RANGE", "ERR_INVALID_TIME"]);

/** Kiểm trước ở client cùng luật với backend (ở tương lai, muộn hơn hạn hiện tại); server vẫn là nơi quyết định. */
export function validateExtendTime(value: string, currentEnd?: string | null, now: Date = new Date()): string | null {
  const iso = fromDateTimeLocalValue(value);
  if (!iso) return "Chọn hạn nộp mới";
  const t = new Date(iso).getTime();
  if (t <= now.getTime()) return "Hạn nộp phải ở tương lai. Hãy chọn lại hạn nộp.";
  if (currentEnd && t <= new Date(currentEnd).getTime()) return "Hạn mới phải muộn hơn hạn nộp hiện tại.";
  return null;
}

interface ExtendFormProps {
  assignmentId: string;
  currentEnd?: string | null;
  onDone?: (message: string) => void;
  onPendingChange?: (pending: boolean) => void;
  submitLabel?: string;
}

export function ExtendForm({ assignmentId, currentEnd, onDone, onPendingChange, submitLabel = "Áp dụng" }: ExtendFormProps) {
  const extend = useExtendAssignment();
  useEffect(() => {
    onPendingChange?.(extend.isPending);
  }, [extend.isPending, onPendingChange]);
  const [value, setValue] = useState(() => toDateTimeLocalValue(currentEnd));
  const [error, setError] = useState<string | undefined>();
  const [status, setStatus] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = validateExtendTime(value, currentEnd);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(undefined);
    extend.mutate(
      { assignmentId, endTime: fromDateTimeLocalValue(value)! },
      {
        onSuccess: (ref) => {
          const message = `Đã dời hạn nộp tới ${formatShortDateTime(ref.end_time)}.`;
          toast.success(message);
          setStatus(message);
          onDone?.(message);
        },
        onError: (err) => {
          const message = getErrorMessage(err, "Không gia hạn được");
          if (EXTEND_FIELD_ERRORS.has(errorCode(err) ?? "")) setError(message);
          else toast.error(message);
        },
      }
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <Input
        type="datetime-local"
        label="Hạn mới"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={error}
        helperText={`Hạn hiện tại: ${formatShortDateTime(currentEnd)}. Học viên đã có gia hạn riêng muộn hơn vẫn giữ hạn riêng.`}
      />
      <Button type="submit" size="sm" isLoading={extend.isPending}>
        {submitLabel}
      </Button>
      <ActionStatus message={status} />
    </form>
  );
}

export function ExtendDialog({
  open,
  onOpenChange,
  assignmentId,
  assignmentTitle,
  currentEnd,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignmentId: string;
  assignmentTitle: string;
  currentEnd?: string | null;
  onDone?: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Gia hạn chung</DialogTitle>
          <DialogDescription>Dời hạn nộp của “{assignmentTitle}” cho cả lớp. Học viên được báo hạn mới.</DialogDescription>
        </DialogHeader>
        <ExtendForm
          assignmentId={assignmentId}
          currentEnd={currentEnd}
          onPendingChange={setPending}
          onDone={(message) => {
            onDone?.(message);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ─── Duyệt / từ chối gia hạn riêng ─────────────────────────────────────────

interface ExtensionDecisionProps {
  requestId: string;
  assignmentId: string;
  studentName: string;
  onDone?: (message: string) => void;
}

export function ExtensionDecision({ requestId, assignmentId, studentName, onDone }: ExtensionDecisionProps) {
  const decide = useDecideExtension();
  const [status, setStatus] = useState<string | null>(null);
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);

  const run = (approve: boolean) => {
    setPending(approve ? "approve" : "reject");
    decide.mutate(
      { requestId, assignmentId, approve },
      {
        onSuccess: (req) => {
          const message = approve
            ? `Đã duyệt gia hạn cho ${studentName} đến ${formatShortDateTime(req.approved_until ?? req.requested_until)}.`
            : `Đã từ chối gia hạn của ${studentName}.`;
          toast.success(message);
          setStatus(message);
          onDone?.(message);
        },
        onError: (error) => {
          const message = getErrorMessage(error, "Không xử lý được yêu cầu gia hạn");
          toast.error(message);
          setStatus(message);
        },
        onSettled: () => setPending(null),
      }
    );
  };

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex gap-2">
        <Button
          size="sm"
          aria-label={`Duyệt gia hạn cho ${studentName}`}
          disabled={decide.isPending}
          isLoading={pending === "approve"}
          onClick={() => run(true)}
        >
          Duyệt
        </Button>
        <Button
          size="sm"
          variant="outline"
          aria-label={`Từ chối gia hạn của ${studentName}`}
          disabled={decide.isPending}
          isLoading={pending === "reject"}
          onClick={() => run(false)}
        >
          Từ chối
        </Button>
      </span>
      <ActionStatus message={status} />
    </span>
  );
}

// ─── Chấm lại ──────────────────────────────────────────────────────────────

/** Chấm lại tay (chỉ bài code). Điểm đã chốt không tự cập nhật: nhắc giảng viên xem lại. */
export function RegradeAction({ assignmentId, assignmentTitle }: { assignmentId: string; assignmentTitle: string }) {
  const regrade = useRegradeAssignment();
  const [status, setStatus] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        size="sm"
        variant="outline"
        aria-label={`Chấm lại ${assignmentTitle}`}
        isLoading={regrade.isPending}
        onClick={() =>
          regrade.mutate(assignmentId, {
            onSuccess: (r) => {
              const message =
                `Đã đưa ${r.marked} bài nộp vào hàng chấm lại.` +
                (r.finalized_grades > 0 ? ` ${r.finalized_grades} điểm đã chốt không tự cập nhật, hãy xem lại sau khi chấm xong.` : "");
              toast.success(message);
              setStatus(message);
            },
            onError: (error) => {
              const message = getErrorMessage(error, "Không chấm lại được");
              toast.error(message);
              setStatus(message);
            },
          })
        }
      >
        Chấm lại
      </Button>
      <ActionStatus message={status} />
    </span>
  );
}

// ─── Công bố bản nháp ──────────────────────────────────────────────────────

/**
 * Giao một bản nháp: POST /assignments/:id/publish (buổi học, nếu có, đã nằm trên bài nên không cần body). Có xác nhận vì
 * học viên được báo. `label` là chữ trên nút ("Giao ngay" ở việc cần làm, "Công bố" ở chi tiết bài).
 */
export function PublishDraftAction({
  assignmentId,
  title,
  className,
  label = "Giao ngay",
}: {
  assignmentId: string;
  title: string;
  className?: string;
  label?: string;
}) {
  const publish = usePublishDraft();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={publish.isPending} aria-label={`${label} ${title}`}>
        {label}
      </Button>
      <ActionStatus message={status} />
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => !publish.isPending && setOpen(next)}
        title="Giao bài ngay?"
        description={`“${title}” sẽ được giao cho ${className ?? "lớp"} và học viên nhận thông báo.`}
        confirmLabel={label}
        pending={publish.isPending}
        onConfirm={() =>
          publish.mutate(assignmentId, {
            onSuccess: () => {
              setOpen(false);
              const message = `Đã giao “${title}”.`;
              toast.success(message);
              setStatus(message);
            },
            onError: (error) => {
              setOpen(false);
              const message =
                errorCode(error) === "ERR_DUE_DATE_IN_PAST"
                  ? "Hạn nộp của bản nháp đã qua. Hãy sửa hạn nộp rồi giao lại."
                  : getErrorMessage(error, "Không giao được bài");
              toast.error(message);
              setStatus(message);
            },
          })
        }
      />
    </span>
  );
}
