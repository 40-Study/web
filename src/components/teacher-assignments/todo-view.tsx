"use client";

/**
 * A1 "Việc cần làm": trang mặc định của Bài tập. Nhóm việc theo mức gấp (gia hạn chờ duyệt → chờ chốt điểm → quá hạn còn
 * người chưa nộp → bài nộp treo / lỗi chấm → sắp hết hạn → nháp / hẹn giờ), mỗi dòng có thao tác ngay tại chỗ. Nhóm trống
 * thì ẩn hẳn; tất cả trống thì một dòng "Không còn việc cần làm".
 *
 * Bố cục phẳng: tiêu đề nhóm + danh sách có vạch chia, số liệu viết liền trong câu (không ô màu, không thẻ cho từng dòng).
 */

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error-messages";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { usePublishDraft, useTeacherTodo } from "@/hooks/queries/use-assignment-manage";
import type { ManageScope, TeacherAssignmentItem, TeacherTodo, TodoExtensionItem } from "@/services/assignment-manage.service";
import {
  ActionStatus,
  ExtendDialog,
  RegradeAction,
  ExtensionDecision,
  FinalizeDialog,
  RemindAction,
  ZeroGradesAction,
} from "./assignment-actions";
import {
  STATUS_LABEL,
  assignmentEditHref,
  assignmentHref,
  assignmentMeta,
  canWriteAssignment,
  draftEditHref,
  errorCode,
  formatShortDateTime,
  quickGradeHref,
  studentHref,
  submissionsPageHref,
  timeLeftLabel,
  zeroGradeVisible,
} from "./assignment-manage-format";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

interface TodoViewProps {
  scope: ManageScope;
  onShowAll: () => void;
  onScopeForbidden?: () => void;
}

export function TodoView({ scope, onShowAll, onScopeForbidden }: TodoViewProps) {
  const { data, isLoading, error, refetch } = useTeacherTodo(scope);

  if (isLoading) {
    return (
      <SectionSkeleton kind="list" label="Đang tải việc cần làm" />
    );
  }

  if (error || !data) {
    const forbiddenOrg = scope === "org" && errorCode(error) === "ERR_FORBIDDEN";
    return (
      <div role="alert" className="space-y-3 py-8 text-center text-sm">
        <p className="text-muted-foreground">
          {forbiddenOrg
            ? "Chỉ chủ của tổ chức đang chọn mới xem được việc của toàn tổ chức."
            : getErrorMessage(error, "Không tải được việc cần làm")}
        </p>
        {forbiddenOrg && onScopeForbidden ? (
          <Button size="sm" variant="outline" onClick={onScopeForbidden}>
            Xem việc của tôi
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            Thử lại
          </Button>
        )}
      </div>
    );
  }

  return <TodoContent todo={data} scope={scope} onShowAll={onShowAll} />;
}

function totalTodo(todo: TeacherTodo, scope: ManageScope) {
  return scope === "org" ? todo.org_badge_count ?? 0 : todo.badge_count;
}

function TodoContent({ todo, scope, onShowAll }: { todo: TeacherTodo; scope: ManageScope; onShowAll: () => void }) {
  const awaitingSubmissions = todo.awaiting_finalization.items.reduce(
    (sum, a) => sum + a.awaiting_finalization_count + a.needs_manual_grading_count,
    0
  );
  const empty =
    todo.pending_extensions.count +
      todo.awaiting_finalization.count +
      todo.overdue_missing.count +
      todo.due_soon.count +
      todo.stuck_submissions.count +
      todo.unpublished.count ===
    0;

  if (empty) {
    return (
      <div className="py-10 text-center">
        <p className="text-base font-medium">Không còn việc cần làm.</p>
        <Button variant="link" onClick={onShowAll}>
          Xem tất cả bài tập
        </Button>
      </div>
    );
  }

  const legend: { id: string; count: number; label: string }[] = [
    { id: "todo-extensions", count: todo.pending_extensions.count, label: "gia hạn chờ duyệt" },
    { id: "todo-overdue", count: todo.overdue_missing.count, label: "bài quá hạn còn học viên chưa nộp" },
    { id: "todo-stuck", count: todo.stuck_submissions.count, label: "bài có bài nộp treo / lỗi chấm" },
    { id: "todo-unpublished", count: todo.unpublished.count, label: "bài nháp / hẹn giờ" },
  ].filter((l) => l.count > 0);

  return (
    <div className="space-y-8">
      <section aria-labelledby="todo-summary-heading" className="space-y-2">
        <h2 id="todo-summary-heading" className="sr-only">
          Tóm tắt
        </h2>
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>
            <strong className="text-2xl font-semibold text-foreground tabular-nums">{totalTodo(todo, scope)}</strong> việc đang chờ
          </span>
          <span>
            <strong className="text-2xl font-semibold text-foreground tabular-nums">{awaitingSubmissions}</strong> bài nộp chờ chốt điểm
          </span>
          <span>
            <strong className="text-2xl font-semibold text-foreground tabular-nums">{todo.due_soon.count}</strong> bài hết hạn trong 48 giờ
          </span>
        </p>
        {legend.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Đi tới nhóm việc">
            {legend.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`} className="text-primary-700 underline-offset-4 hover:underline dark:text-primary-300">
                  {l.count} {l.label}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ExtensionsSection bucket={todo.pending_extensions} />
      <AwaitingSection bucket={todo.awaiting_finalization} />
      <OverdueSection bucket={todo.overdue_missing} />
      <StuckSection bucket={todo.stuck_submissions} />
      <DueSoonSection bucket={todo.due_soon} />
      <UnpublishedSection bucket={todo.unpublished} />
    </div>
  );
}

function SectionShell({
  id,
  title,
  count,
  children,
  actions,
}: {
  id: string;
  title: string;
  count: number;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2">
        <h2 id={`${id}-heading`} className="text-base font-semibold">
          {title} <span className="ml-1 font-normal text-muted-foreground tabular-nums">{count}</span>
        </h2>
        {actions}
      </div>
      <ul className="divide-y">{children}</ul>
    </section>
  );
}

function Row({ title, meta, children }: { title: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="font-medium">{title}</div>
        {meta && <div className="text-sm text-muted-foreground">{meta}</div>}
      </div>
      {children && <div className="flex flex-wrap items-start gap-2 sm:justify-end">{children}</div>}
    </li>
  );
}

function MoreRow({ shown, count }: { shown: number; count: number }) {
  if (count <= shown) return null;
  return <li className="py-2 text-sm text-muted-foreground">+ {count - shown} mục khác</li>;
}

function AssignmentTitleLink({ a, tab }: { a: TeacherAssignmentItem; tab?: string }) {
  return (
    <Link href={assignmentHref(a.id, tab)} className="hover:underline">
      {a.title}
    </Link>
  );
}

// ─── Gia hạn chờ duyệt ─────────────────────────────────────────────────────

function extensionMeta(item: TodoExtensionItem, now = new Date()) {
  const overdue = item.requested_until && new Date(item.requested_until).getTime() <= now.getTime();
  return { overdue };
}

function ExtensionsSection({ bucket }: { bucket: TeacherTodo["pending_extensions"] }) {
  if (bucket.count === 0) return null;
  return (
    <SectionShell id="todo-extensions" title="Gia hạn chờ duyệt" count={bucket.count}>
      {bucket.items.map((item) => {
        const { overdue } = extensionMeta(item);
        return (
          <Row
            key={item.request_id}
            title={
              <>
                <Link href={studentHref(item.student_id)} className="hover:underline">
                  {item.student_name}
                </Link>
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · xin đến {formatShortDateTime(item.requested_until)} (+{item.requested_days} ngày{overdue ? ", đã quá hạn xin" : ""})
                </span>
              </>
            }
            meta={
              <>
                <Link href={assignmentHref(item.assignment_id, "extensions")} className="hover:underline">
                  {item.assignment_title}
                </Link>
                {item.class_name ? ` · ${item.class_name}` : ""}
                {" · "}
                {item.reason ? `Lý do: “${item.reason}”` : "Không ghi lý do"}
              </>
            }
          >
            <ExtensionDecision requestId={item.request_id} assignmentId={item.assignment_id} studentName={item.student_name} />
          </Row>
        );
      })}
      <MoreRow shown={bucket.items.length} count={bucket.count} />
    </SectionShell>
  );
}

// ─── Chờ chốt điểm ─────────────────────────────────────────────────────────

function AwaitingSection({ bucket }: { bucket: TeacherTodo["awaiting_finalization"] }) {
  const [finalizing, setFinalizing] = useState<TeacherAssignmentItem | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  if (bucket.count === 0) return null;
  return (
    <SectionShell id="todo-awaiting" title="Chờ chốt điểm" count={bucket.count}>
      {bucket.items.map((a) => {
        const parts = [
          a.awaiting_finalization_count > 0 && `${a.awaiting_finalization_count} bài chờ chốt`,
          a.needs_manual_grading_count > 0 && `${a.needs_manual_grading_count} bài cần chấm tay`,
          a.finalized_count > 0 && `${a.finalized_count} đã chốt`,
        ];
        return (
          <Row key={a.id} title={<AssignmentTitleLink a={a} tab="submissions" />} meta={assignmentMeta(a, ...parts)}>
            {canWriteAssignment(a) && (
              <>
                <Button size="sm" variant="outline" asChild>
                  <Link href={quickGradeHref(a.id)} aria-label={`Chấm nhanh ${a.title}`}>
                    Chấm nhanh
                  </Link>
                </Button>
                {a.awaiting_finalization_count > 0 && (
                  <Button size="sm" onClick={() => setFinalizing(a)} aria-label={`Chốt hàng loạt ${a.title}`}>
                    Chốt hàng loạt
                  </Button>
                )}
              </>
            )}
          </Row>
        );
      })}
      <MoreRow shown={bucket.items.length} count={bucket.count} />
      <li className="list-none">
        <ActionStatus message={status} />
      </li>
      {finalizing && (
        <FinalizeDialog
          open
          onOpenChange={(open) => !open && setFinalizing(null)}
          assignmentId={finalizing.id}
          assignmentTitle={finalizing.title}
          onDone={setStatus}
        />
      )}
    </SectionShell>
  );
}

// ─── Quá hạn còn người chưa nộp ────────────────────────────────────────────

function OverdueSection({ bucket }: { bucket: TeacherTodo["overdue_missing"] }) {
  const [extending, setExtending] = useState<TeacherAssignmentItem | null>(null);
  if (bucket.count === 0) return null;
  return (
    <SectionShell id="todo-overdue" title="Quá hạn, còn học viên chưa nộp" count={bucket.count}>
      {bucket.items.map((a) => (
        <Row
          key={a.id}
          title={<AssignmentTitleLink a={a} tab="missing" />}
          meta={assignmentMeta(
            a,
            a.closed_at ? `đóng sớm ${formatShortDateTime(a.closed_at)}` : `hết hạn ${formatShortDateTime(a.end_time)}`,
            `${a.unresolved_missing_count}/${a.student_count} chưa nộp`
          )}
        >
          {canWriteAssignment(a) && (
            <>
              <RemindAction assignmentId={a.id} label="Nhắc nộp" ariaLabel={`Nhắc nộp ${a.title}`} />
              <Button size="sm" variant="outline" onClick={() => setExtending(a)} aria-label={`Gia hạn chung ${a.title}`}>
                Gia hạn chung
              </Button>
            </>
          )}
          {/* Chỉ khi backend nói cho 0 sẽ không bị chặn (hết cửa sổ nộp, kể cả luật nộp muộn) và người gọi được ghi. */}
          {zeroGradeVisible(a, true) && (
            <ZeroGradesAction
              assignmentId={a.id}
              assignmentTitle={a.title}
              count={a.unresolved_missing_count}
              ariaLabel={`Cho 0 điểm học viên chưa nộp ${a.title}`}
            />
          )}
        </Row>
      ))}
      <MoreRow shown={bucket.items.length} count={bucket.count} />
      {extending && (
        <ExtendDialog
          open
          onOpenChange={(open) => !open && setExtending(null)}
          assignmentId={extending.id}
          assignmentTitle={extending.title}
          currentEnd={extending.end_time}
        />
      )}
    </SectionShell>
  );
}

// ─── Bài nộp treo / lỗi chấm ───────────────────────────────────────────────

function StuckSection({ bucket }: { bucket: TeacherTodo["stuck_submissions"] }) {
  if (bucket.count === 0) return null;
  return (
    <SectionShell id="todo-stuck" title="Bài nộp treo hoặc lỗi chấm" count={bucket.count}>
      {bucket.items.map((a) => (
        <Row
          key={a.id}
          title={<AssignmentTitleLink a={a} tab="submissions" />}
          meta={assignmentMeta(
            a,
            a.stuck_pending_count > 0 && `${a.stuck_pending_count} bài đang chấm quá 15 phút`,
            a.judge_error_count > 0 && `${a.judge_error_count} bài lỗi máy chấm`
          )}
        >
          {canWriteAssignment(a) && (
            <>
              {a.kind === "code" && <RegradeAction assignmentId={a.id} assignmentTitle={a.title} />}
              <Button size="sm" variant="ghost" asChild>
                <Link href={submissionsPageHref(a.id)} aria-label={`Chấm tay bài nộp ${a.title}`}>
                  Chấm tay
                </Link>
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" asChild>
            <Link href={assignmentHref(a.id, "submissions")} aria-label={`Xem bài nộp ${a.title}`}>
              Xem bài
            </Link>
          </Button>
        </Row>
      ))}
      <MoreRow shown={bucket.items.length} count={bucket.count} />
    </SectionShell>
  );
}

// ─── Sắp hết hạn ───────────────────────────────────────────────────────────

function DueSoonSection({ bucket }: { bucket: TeacherTodo["due_soon"] }) {
  if (bucket.count === 0) return null;
  return (
    <SectionShell id="todo-due-soon" title="Sắp hết hạn (trong 48 giờ)" count={bucket.count}>
      {bucket.items.map((a) => (
        <Row
          key={a.id}
          title={<AssignmentTitleLink a={a} />}
          meta={assignmentMeta(a, `${timeLeftLabel(a.end_time) ?? ""} (${formatShortDateTime(a.end_time)})`, `${a.submitted_count}/${a.student_count} đã nộp`)}
        >
          {a.not_submitted_count > 0 && canWriteAssignment(a) && (
            <RemindAction
              assignmentId={a.id}
              label={`Nhắc ${a.not_submitted_count} học viên`}
              ariaLabel={`Nhắc ${a.not_submitted_count} học viên chưa nộp ${a.title}`}
            />
          )}
        </Row>
      ))}
      <MoreRow shown={bucket.items.length} count={bucket.count} />
    </SectionShell>
  );
}

// ─── Nháp / hẹn giờ ────────────────────────────────────────────────────────

/** "Giao ngay" một bản nháp: POST /assignments/:id/publish (bài theo lớp, không cần buổi). Có xác nhận vì học viên được báo. */
function PublishDraftAction({ a }: { a: TeacherAssignmentItem }) {
  const publish = usePublishDraft();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={publish.isPending} aria-label={`Giao ngay ${a.title}`}>
        Giao ngay
      </Button>
      <ActionStatus message={status} />
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => !publish.isPending && setOpen(next)}
        title="Giao bài ngay?"
        description={`“${a.title}” sẽ được giao cho ${a.class_name ?? "lớp"} và học viên nhận thông báo.`}
        confirmLabel="Giao ngay"
        pending={publish.isPending}
        onConfirm={() =>
          publish.mutate(a.id, {
            onSuccess: () => {
              setOpen(false);
              const message = `Đã giao “${a.title}”.`;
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

function UnpublishedSection({ bucket }: { bucket: TeacherTodo["unpublished"] }) {
  if (bucket.count === 0) return null;
  return (
    <SectionShell id="todo-unpublished" title="Nháp và hẹn giờ giao" count={bucket.count}>
      {bucket.items.map((a) => (
        <Row
          key={a.id}
          title={<AssignmentTitleLink a={a} tab="settings" />}
          meta={assignmentMeta(
            a,
            a.status === "scheduled" ? `Hẹn giao ${formatShortDateTime(a.start_time)}` : STATUS_LABEL[a.status],
            a.end_time ? `hạn ${formatShortDateTime(a.end_time)}` : "chưa có hạn nộp"
          )}
        >
          {canWriteAssignment(a) && (
            <>
              {a.status === "draft" && <PublishDraftAction a={a} />}
              <Button size="sm" variant="ghost" asChild>
                <Link href={assignmentEditHref(a.id)} aria-label={`Sửa đề ${a.title}`}>
                  Sửa đề
                </Link>
              </Button>
              {/* Nháp gắn buổi học: công bố cần chọn buổi ở luồng Khoá → Lớp → Buổi. */}
              {a.status === "draft" && a.session_id && (
                <Button size="sm" variant="ghost" asChild>
                  <Link href={draftEditHref(a.class_id)} aria-label={`Công bố ${a.title} ở Khoá → Lớp → Buổi`}>
                    Công bố ở Khoá → Lớp → Buổi
                  </Link>
                </Button>
              )}
            </>
          )}
        </Row>
      ))}
      <MoreRow shown={bucket.items.length} count={bucket.count} />
    </SectionShell>
  );
}
