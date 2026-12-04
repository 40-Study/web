"use client";

/**
 * Bộ test của màn "Sửa đề" (bài code): xem, thêm (POST), sửa (PUT .../testcases/:tcId), xoá (DELETE) từng test. Mỗi thao tác ghi
 * ngay (không gộp vào nút "Lưu thay đổi" của đề) vì backend chấm lại sau mỗi lần đổi test: khi đã có bài nộp thì hỏi lại trước.
 * Danh sách phẳng có vạch chia, không thẻ cho từng test. `readOnly` (người chỉ xem): chỉ liệt kê, không thao tác.
 */

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { getErrorMessage } from "@/lib/error-messages";
import {
  useAssignmentEditTestCases,
  useCreateAssignmentTestCase,
  useDeleteAssignmentTestCase,
  useUpdateAssignmentTestCase,
} from "@/hooks/queries/use-assignment-manage";
import type { TestCaseUpdatePayload } from "@/services/assignment-manage.service";
import type { TestCaseResponseDTO } from "@/services/assignment.service";
import { ActionStatus } from "../assignment-actions";
import { errorCode } from "../assignment-manage-format";

export const REGRADE_NOTE = "Bài nộp sẽ được chấm lại theo bộ test mới. Điểm đã chốt không tự cập nhật.";

interface TestCaseDraft {
  input: string;
  expected: string;
  hidden: boolean;
}

/** Body PUT chỉ gồm phần đã đổi; rỗng = không có gì để lưu. */
export function testCaseChanges(tc: TestCaseResponseDTO, draft: TestCaseDraft): TestCaseUpdatePayload {
  const body: TestCaseUpdatePayload = {};
  if (draft.input !== tc.input) body.input = draft.input;
  if (draft.expected !== tc.expected_output) body.expected_output = draft.expected;
  if (draft.hidden !== tc.is_hidden) body.is_hidden = draft.hidden;
  return body;
}

export function testCaseErrorMessage(error: unknown, fallback: string): string {
  switch (errorCode(error)) {
    case "ASSIGNMENT_NO_TEST_CASES":
      return "Bài đang công bố cần ít nhất một test case. Hãy thêm test mới trước khi xoá test này.";
    case "ERR_NOT_FOUND":
      return "Không tìm thấy test case này (có thể đã bị xoá). Hãy tải lại trang.";
    case "ERR_FORBIDDEN":
      return "Bạn không có quyền sửa bộ test của bài này.";
    default:
      return getErrorMessage(error, fallback);
  }
}

type PendingAction =
  | { kind: "create"; draft: TestCaseDraft }
  | { kind: "update"; tc: TestCaseResponseDTO; number: number; body: TestCaseUpdatePayload }
  | { kind: "delete"; tc: TestCaseResponseDTO; number: number };

export function AssignmentTestCases({
  assignmentId,
  submissionCount,
  readOnly = false,
}: {
  assignmentId: string;
  submissionCount: number;
  readOnly?: boolean;
}) {
  const { data, isLoading, error, refetch } = useAssignmentEditTestCases(assignmentId);
  const create = useCreateAssignmentTestCase();
  const update = useUpdateAssignmentTestCase();
  const remove = useDeleteAssignmentTestCase();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState<PendingAction | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  /** Form thêm / sửa đang mở có nội dung chưa lưu. */
  const [formDirty, setFormDirty] = useState(false);
  /** Việc chờ làm sau khi người dùng đồng ý bỏ nội dung đang nhập dở. */
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const pending = create.isPending || update.isPending || remove.isPending;
  const hasSubmissions = submissionCount > 0;

  const testCases = [...(data ?? [])].sort((a, b) => a.display_order - b.display_order);

  /** Mở form khác / huỷ khi form đang mở còn nội dung chưa lưu: hỏi lại trước khi bỏ. */
  const guard = (next: () => void) => {
    if ((editingId !== null || adding) && formDirty) setDiscard(() => next);
    else next();
  };
  const closeForms = () => {
    setEditingId(null);
    setAdding(false);
    setFormDirty(false);
  };

  const report = (message: string, ok: boolean) => {
    if (ok) toast.success(message);
    else toast.error(message);
    setStatus(message);
  };

  const run = (action: PendingAction) => {
    setConfirm(null);
    const regraded = hasSubmissions ? " Bài nộp đang được chấm lại." : "";
    if (action.kind === "create") {
      const nextOrder = testCases.reduce((max, tc) => Math.max(max, tc.display_order), -1) + 1;
      create.mutate(
        {
          assignmentId,
          body: { input: action.draft.input, expected_output: action.draft.expected, is_hidden: action.draft.hidden, display_order: nextOrder },
        },
        {
          onSuccess: () => {
            closeForms();
            report(`Đã thêm test ${testCases.length + 1}.${regraded}`, true);
          },
          onError: (e) => report(testCaseErrorMessage(e, "Không thêm được test case"), false),
        }
      );
    } else if (action.kind === "update") {
      const touchesResult = action.body.input !== undefined || action.body.expected_output !== undefined || action.body.is_hidden !== undefined;
      update.mutate(
        { assignmentId, testCaseId: action.tc.id, body: action.body },
        {
          onSuccess: () => {
            closeForms();
            report(`Đã lưu test ${action.number}.${touchesResult ? regraded : ""}`, true);
          },
          onError: (e) => report(testCaseErrorMessage(e, "Không lưu được test case"), false),
        }
      );
    } else {
      remove.mutate(
        { assignmentId, testCaseId: action.tc.id },
        {
          onSuccess: () => report(`Đã xoá test ${action.number}.${regraded}`, true),
          onError: (e) => report(testCaseErrorMessage(e, "Không xoá được test case"), false),
        }
      );
    }
  };

  /** Thêm / sửa nội dung khi đã có bài nộp: hỏi lại (chấm lại cả lớp). Xoá: luôn hỏi lại. */
  const request = (action: PendingAction) => {
    if (action.kind === "delete" || hasSubmissions) setConfirm(action);
    else run(action);
  };

  return (
    <section aria-labelledby="edit-testcases-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2">
        <h2 id="edit-testcases-heading" className="text-base font-semibold">
          Bộ test <span className="ml-1 font-normal text-muted-foreground tabular-nums">{testCases.length}</span>
        </h2>
        {!readOnly && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              guard(() => {
                closeForms();
                setAdding(true);
              })
            }
            disabled={adding || pending}
          >
            Thêm test case
          </Button>
        )}
      </div>
      {hasSubmissions && !readOnly && (
        <p className="text-sm text-muted-foreground">
          Đã có {submissionCount} học viên nộp bài: thêm, sửa nội dung, đổi ẩn/hiện hoặc xoá test thì bài nộp sẽ được chấm lại.
        </p>
      )}

      {isLoading ? (
        <p className="py-4 text-sm text-muted-foreground" aria-busy="true">
          Đang tải bộ test…
        </p>
      ) : error ? (
        <div role="alert" className="space-y-2 py-4 text-sm">
          <p className="text-muted-foreground">{getErrorMessage(error, "Không tải được bộ test")}</p>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Thử lại
          </Button>
        </div>
      ) : testCases.length === 0 && !adding ? (
        <p className="py-4 text-sm text-muted-foreground">Bài chưa có test case. Bài code cần ít nhất một test để công bố và chấm.</p>
      ) : (
        <ol className="divide-y" aria-label="Danh sách test case">
          {testCases.map((tc, idx) => {
            const number = idx + 1;
            return (
              <li key={tc.id} className="py-3">
                {editingId === tc.id ? (
                  <TestCaseForm
                    heading={`Sửa test ${number}`}
                    initial={{ input: tc.input, expected: tc.expected_output, hidden: tc.is_hidden }}
                    pending={update.isPending}
                    submitLabel="Lưu test"
                    onDirtyChange={setFormDirty}
                    onCancel={() => guard(closeForms)}
                    onSubmit={(draft) => {
                      const body = testCaseChanges(tc, draft);
                      if (Object.keys(body).length === 0) {
                        closeForms();
                        return;
                      }
                      request({ kind: "update", tc, number, body });
                    }}
                  />
                ) : (
                  <TestCaseRow
                    tc={tc}
                    number={number}
                    disabled={pending}
                    readOnly={readOnly}
                    onEdit={() =>
                      guard(() => {
                        closeForms();
                        setEditingId(tc.id);
                      })
                    }
                    onDelete={() => request({ kind: "delete", tc, number })}
                  />
                )}
              </li>
            );
          })}
          {adding && (
            <li className="py-3">
              <TestCaseForm
                heading={`Test mới (${testCases.length + 1})`}
                initial={{ input: "", expected: "", hidden: false }}
                pending={create.isPending}
                submitLabel="Thêm test"
                onDirtyChange={setFormDirty}
                onCancel={() => guard(closeForms)}
                onSubmit={(draft) => request({ kind: "create", draft })}
              />
            </li>
          )}
        </ol>
      )}
      <ActionStatus message={status} />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={
          confirm?.kind === "delete"
            ? `Xoá test ${confirm.number}?`
            : confirm?.kind === "update"
              ? `Lưu test ${confirm.number}?`
              : "Thêm test case?"
        }
        description={
          confirm?.kind === "delete"
            ? `Test sẽ bị xoá và không khôi phục được.${hasSubmissions ? ` ${REGRADE_NOTE}` : ""}`
            : `Đã có ${submissionCount} học viên nộp bài. ${REGRADE_NOTE}`
        }
        confirmLabel={confirm?.kind === "delete" ? "Xoá test" : confirm?.kind === "update" ? "Lưu và chấm lại" : "Thêm và chấm lại"}
        destructive={confirm?.kind === "delete"}
        onConfirm={() => confirm && run(confirm)}
      />
      <ConfirmDialog
        open={discard !== null}
        onOpenChange={(open) => !open && setDiscard(null)}
        title="Bỏ nội dung test đang nhập?"
        description="Test đang thêm / sửa có nội dung chưa lưu. Tiếp tục thì nội dung này sẽ mất."
        confirmLabel="Bỏ nội dung"
        cancelLabel="Tiếp tục sửa"
        destructive
        onConfirm={() => {
          const next = discard;
          setDiscard(null);
          next?.();
        }}
      />
    </section>
  );
}

function TestCaseRow({
  tc,
  number,
  disabled,
  readOnly,
  onEdit,
  onDelete,
}: {
  tc: TestCaseResponseDTO;
  number: number;
  disabled: boolean;
  readOnly: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          Test {number}
          <span className="font-normal text-muted-foreground"> · {tc.is_hidden ? "test ẩn" : "công khai"}</span>
        </p>
        {!readOnly && (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={onEdit} disabled={disabled} aria-label={`Sửa test ${number}`}>
            Sửa
          </Button>
          <Button size="sm" variant="destructiveGhost" onClick={onDelete} disabled={disabled} aria-label={`Xoá test ${number}`}>
            Xoá
          </Button>
        </div>
        )}
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Đầu vào</dt>
          <dd>
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-2 font-mono text-xs">{tc.input}</pre>
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted-foreground">Đầu ra mong đợi</dt>
          <dd>
            <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/50 p-2 font-mono text-xs">
              {tc.expected_output}
            </pre>
          </dd>
        </div>
      </dl>
    </div>
  );
}

function TestCaseForm({
  heading,
  initial,
  pending,
  submitLabel,
  onDirtyChange,
  onCancel,
  onSubmit,
}: {
  heading: string;
  initial: TestCaseDraft;
  pending: boolean;
  submitLabel: string;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
  onSubmit: (draft: TestCaseDraft) => void;
}) {
  const [draft, setDraft] = useState<TestCaseDraft>(initial);
  const dirty = draft.input !== initial.input || draft.expected !== initial.expected || draft.hidden !== initial.hidden;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const [errors, setErrors] = useState<{ input?: string; expected?: string }>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = {
      input: draft.input.trim() ? undefined : "Đầu vào không được để trống.",
      expected: draft.expected.trim() ? undefined : "Đầu ra mong đợi không được để trống.",
    };
    setErrors(next);
    if (next.input || next.expected) return;
    onSubmit(draft);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-2" aria-label={heading}>
      <p className="text-sm font-medium">{heading}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Textarea
          label="Đầu vào"
          value={draft.input}
          onChange={(e) => setDraft((d) => ({ ...d, input: e.target.value }))}
          rows={3}
          className="font-mono text-sm"
          spellCheck={false}
          error={errors.input}
          aria-invalid={errors.input ? true : undefined}
        />
        <Textarea
          label="Đầu ra mong đợi"
          value={draft.expected}
          onChange={(e) => setDraft((d) => ({ ...d, expected: e.target.value }))}
          rows={3}
          className="font-mono text-sm"
          spellCheck={false}
          error={errors.expected}
          aria-invalid={errors.expected ? true : undefined}
        />
      </div>
      <Label className="flex items-center gap-2 font-normal">
        <Checkbox checked={draft.hidden} onCheckedChange={(v) => setDraft((d) => ({ ...d, hidden: v === true }))} />
        Test ẩn (học viên không thấy đầu vào / đầu ra)
      </Label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" isLoading={pending}>
          {submitLabel}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={pending}>
          Huỷ
        </Button>
      </div>
    </form>
  );
}
