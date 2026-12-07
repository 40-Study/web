"use client";

/**
 * Tab "Cài đặt" của chi tiết bài: sửa đề, gia hạn chung, đóng sớm / mở lại nhận bài, nhân bản sang lớp khác, chấm lại (bài
 * code), đường sang trang chấm chi tiết cũ, xoá bài. Đóng sớm và xoá luôn có hộp xác nhận. Người chỉ xem (`can_write === false`
 * trên `assignment` của /stats) chỉ còn đường xem bài nộp, không có mục ghi nào.
 */

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/common/option-select";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { getErrorMessage } from "@/lib/error-messages";
import { useMyClasses } from "@/hooks/queries/use-classes";
import {
  useCloseAssignment,
  useDeleteManagedAssignment,
  useDuplicateAssignment,
  useReopenAssignment,
  removeDeletedAssignmentQueries,
} from "@/hooks/queries/use-assignment-manage";
import type { TeacherAssignmentRef } from "@/services/assignment-manage.service";
import { ActionStatus, ExtendForm, RegradeAction } from "../assignment-actions";
import {
  assignmentEditHref,
  assignmentHref,
  canWriteAssignment,
  draftEditHref,
  errorCode,
  formatShortDateTime,
  fromDateTimeLocalValue,
} from "../assignment-manage-format";

function SettingsSection({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-3 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-8">
      <div>
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}

export function SettingsTab({ assignment, submittedCount = 0 }: { assignment: TeacherAssignmentRef; submittedCount?: number }) {
  const published = assignment.status !== "draft" && assignment.status !== "scheduled";

  if (!canWriteAssignment(assignment)) {
    return (
      <div className="divide-y">
        <p className="pb-6 text-sm text-muted-foreground" role="note">
          Bạn chỉ xem được bài này: sửa đề, gia hạn, đóng / mở, nhân bản, chấm lại và xoá dành cho người quản lý bài.
        </p>
        <SettingsSection id="settings-detail" title="Bài nộp chi tiết" description="Xem từng bài nộp của học viên.">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/teacher/assignments/${assignment.id}/submissions`}>Mở trang bài nộp</Link>
          </Button>
        </SettingsSection>
      </div>
    );
  }

  return (
    <div className="divide-y">
      <SettingsSection
        id="settings-edit"
        title="Đề bài"
        description={
          assignment.kind === "code"
            ? "Sửa tên, yêu cầu, hạn nộp, luật nộp muộn, giới hạn chấm và bộ test."
            : "Sửa tên, yêu cầu, hạn nộp và luật nộp muộn."
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href={assignmentEditHref(assignment.id)}>Sửa đề</Link>
          </Button>
          {/* Bản nháp gắn buổi học vẫn công bố ở luồng Khoá → Lớp → Buổi (cần chọn buổi). */}
          {assignment.status === "draft" && (
            <Button size="sm" variant="ghost" asChild>
              <Link href={draftEditHref(assignment.class_id, assignment.session_id)}>Công bố ở Khoá → Lớp → Buổi</Link>
            </Button>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        id="settings-extend"
        title="Gia hạn chung"
        description="Dời hạn nộp cho cả lớp. Học viên đã có gia hạn riêng muộn hơn vẫn giữ hạn riêng."
      >
        <ExtendForm assignmentId={assignment.id} currentEnd={assignment.end_time} />
      </SettingsSection>

      <SettingsSection
        id="settings-close"
        title={assignment.status === "closed" ? "Mở lại nhận bài" : "Đóng sớm"}
        description={
          assignment.status === "closed"
            ? `Bài đã đóng lúc ${formatShortDateTime(assignment.closed_at)}. Mở lại thì giữ nguyên hạn nộp.`
            : "Ngừng nhận bài ngay bây giờ. Học viên có gia hạn riêng còn hiệu lực vẫn nộp được."
        }
      >
        <CloseReopen assignment={assignment} published={published} />
      </SettingsSection>

      <SettingsSection
        id="settings-duplicate"
        title="Nhân bản / giao cho lớp khác"
        description="Tạo bản nháp gồm đề và mọi test case (kể cả test ẩn). Không sao chép bài nộp, điểm, gia hạn."
      >
        <DuplicateForm assignment={assignment} />
      </SettingsSection>

      {assignment.kind === "code" && (
        <SettingsSection
          id="settings-regrade"
          title="Chấm lại"
          description="Chấm lại bài nộp mới nhất của mỗi học viên theo bộ test hiện tại. Điểm đã chốt không tự cập nhật."
        >
          <RegradeAction assignmentId={assignment.id} assignmentTitle={assignment.title} />
        </SettingsSection>
      )}

      <SettingsSection id="settings-detail" title="Chấm chi tiết" description="Trang chấm cũ: xem từng bài nộp, nhập điểm và nhận xét.">
        <Button size="sm" variant="outline" asChild>
          <Link href={`/teacher/assignments/${assignment.id}/submissions`}>Mở trang chấm chi tiết</Link>
        </Button>
      </SettingsSection>

      <SettingsSection
        id="settings-delete"
        title="Xoá bài tập"
        description="Xoá hẳn đề và bộ test. Chỉ xoá được khi chưa có học viên nộp bài."
      >
        <DeleteAssignment assignment={assignment} submittedCount={submittedCount} />
      </SettingsSection>
    </div>
  );
}

export const DELETE_HAS_SUBMISSIONS_MESSAGE =
  "Bài đã có học viên nộp nên không xoá được. Muốn ngừng nhận bài, dùng “Đóng nhận bài” ở trên.";

function DeleteAssignment({ assignment, submittedCount }: { assignment: TeacherAssignmentRef; submittedCount: number }) {
  const remove = useDeleteManagedAssignment();
  const router = useRouter();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const deletedRef = useRef(false);
  const blocked = submittedCount > 0;

  // Bỏ cache của bài đã xoá khi trang chi tiết gỡ (sau khi chuyển về danh sách), để không gọi lại thành 404 lúc còn hiện.
  useEffect(
    () => () => {
      if (deletedRef.current) removeDeletedAssignmentQueries(qc, assignment.id);
    },
    [qc, assignment.id]
  );

  return (
    <div className="space-y-2">
      <Button
        size="sm"
        variant="destructiveGhost"
        onClick={() => setConfirming(true)}
        disabled={blocked}
        aria-describedby={blocked ? "settings-delete-blocked" : undefined}
      >
        Xoá bài tập
      </Button>
      {blocked && (
        <p id="settings-delete-blocked" className="text-xs text-muted-foreground">
          Đã có {submittedCount} học viên nộp bài nên không xoá được. Muốn ngừng nhận bài, dùng “Đóng nhận bài” ở trên.
        </p>
      )}
      <ActionStatus message={status} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => !remove.isPending && setConfirming(open)}
        title="Xoá bài tập?"
        description={`“${assignment.title}” cùng bộ test sẽ bị xoá và không khôi phục được.`}
        confirmLabel="Xoá bài tập"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(assignment.id, {
            onSuccess: () => {
              setConfirming(false);
              deletedRef.current = true;
              toast.success(`Đã xoá “${assignment.title}”.`);
              router.replace("/teacher/assignments?tab=all");
            },
            onError: (e) => {
              setConfirming(false);
              const code = errorCode(e);
              const message =
                code === "ERR_ASSIGNMENT_HAS_SUBMISSIONS"
                  ? DELETE_HAS_SUBMISSIONS_MESSAGE
                  : code === "ERR_FORBIDDEN"
                    ? "Bạn chỉ xem được bài này, không xoá được."
                    : getErrorMessage(e, "Không xoá được bài tập");
              toast.error(message);
              setStatus(message);
            },
          })
        }
      />
    </div>
  );
}

function CloseReopen({ assignment, published }: { assignment: TeacherAssignmentRef; published: boolean }) {
  const close = useCloseAssignment();
  const reopen = useReopenAssignment();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (assignment.status === "closed") {
    return (
      <div className="space-y-2">
        <Button
          size="sm"
          variant="outline"
          isLoading={reopen.isPending}
          onClick={() =>
            reopen.mutate(assignment.id, {
              onSuccess: () => {
                toast.success("Đã mở lại nhận bài.");
                setStatus("Đã mở lại nhận bài.");
              },
              onError: (e) => {
                const message = getErrorMessage(e, "Không mở lại được");
                toast.error(message);
                setStatus(message);
              },
            })
          }
        >
          Mở lại nhận bài
        </Button>
        <ActionStatus message={status} />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Button size="sm" variant="destructiveGhost" disabled={!published} onClick={() => setConfirming(true)}>
        Đóng nhận bài
      </Button>
      {!published && <p className="text-xs text-muted-foreground">Bài chưa công bố nên chưa cần đóng.</p>}
      <ActionStatus message={status} />
      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => !close.isPending && setConfirming(open)}
        title="Đóng nhận bài ngay?"
        description={`Học viên sẽ không nộp được “${assignment.title}” nữa (trừ người có gia hạn riêng còn hiệu lực). Bạn có thể mở lại sau.`}
        confirmLabel="Đóng nhận bài"
        destructive
        pending={close.isPending}
        onConfirm={() =>
          close.mutate(assignment.id, {
            onSuccess: () => {
              setConfirming(false);
              toast.success("Đã đóng nhận bài.");
              setStatus("Đã đóng nhận bài.");
            },
            onError: (e) => {
              setConfirming(false);
              const message = getErrorMessage(e, "Không đóng được bài");
              toast.error(message);
              setStatus(message);
            },
          })
        }
      />
    </div>
  );
}

const DUPLICATE_FIELD_ERRORS: Record<string, "class" | "end"> = {
  ERR_NOT_FOUND: "class",
  CLASS_ARCHIVED: "class",
  PLATFORM_FEE_EXPIRED: "class",
  ERR_DUE_DATE_IN_PAST: "end",
  ERR_INVALID_TIME_RANGE: "end",
  ERR_INVALID_TIME: "end",
};

function DuplicateForm({ assignment }: { assignment: TeacherAssignmentRef }) {
  const duplicate = useDuplicateAssignment();
  const { data: classes } = useMyClasses();
  const [classId, setClassId] = useState("");
  const [title, setTitle] = useState("");
  const [endValue, setEndValue] = useState("");
  const [errors, setErrors] = useState<{ class?: string; end?: string }>({});
  const [created, setCreated] = useState<{ id: string; message: string } | null>(null);

  const options = [
    { value: "", label: "Chọn lớp…" },
    ...(classes ?? []).filter((c) => c.can_manage !== false).map((c) => ({ value: c.id, label: c.name })),
  ];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!classId) next.class = "Chọn lớp đích";
    const endIso = endValue ? fromDateTimeLocalValue(endValue) : null;
    if (endValue && (!endIso || new Date(endIso).getTime() <= Date.now())) next.end = "Hạn nộp phải ở tương lai. Hãy chọn lại hạn nộp.";
    setErrors(next);
    if (next.class || next.end) return;
    duplicate.mutate(
      {
        assignmentId: assignment.id,
        input: { class_id: classId, ...(title.trim() ? { title: title.trim() } : {}), ...(endIso ? { end_time: endIso } : {}) },
      },
      {
        onSuccess: (r) => {
          const className = options.find((o) => o.value === classId)?.label ?? "lớp đích";
          const message = `Đã tạo bản nháp ở ${className} (${r.test_case_count} test case, ${r.hidden_test_case_count} test ẩn).`;
          toast.success(message);
          setCreated({ id: r.assignment.id, message });
        },
        onError: (err) => {
          const message = getErrorMessage(err, "Không nhân bản được bài tập");
          const field = DUPLICATE_FIELD_ERRORS[errorCode(err) ?? ""];
          if (field) setErrors({ [field]: errorCode(err) === "ERR_NOT_FOUND" ? "Không tìm thấy lớp hoặc bạn không quản lý lớp này." : message });
          else toast.error(message);
        },
      }
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div>
        <Label htmlFor="duplicate-class" className="mb-2 block">
          Lớp đích
        </Label>
        <OptionSelect
          id="duplicate-class"
          value={classId}
          options={options}
          onValueChange={setClassId}
          aria-invalid={!!errors.class}
          aria-describedby={errors.class ? "duplicate-class-error" : undefined}
        />
        {errors.class && (
          <p id="duplicate-class-error" role="alert" className="mt-1 text-sm text-destructive">
            {errors.class}
          </p>
        )}
      </div>
      <Input label="Tên bản sao (tuỳ chọn)" placeholder={assignment.title} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Input
        type="datetime-local"
        label="Hạn nộp mới (tuỳ chọn)"
        value={endValue}
        onChange={(e) => setEndValue(e.target.value)}
        error={errors.end}
        helperText="Để trống thì giữ hạn của bài gốc nếu còn ở tương lai."
      />
      <Button type="submit" size="sm" isLoading={duplicate.isPending}>
        Nhân bản
      </Button>
      <ActionStatus message={created?.message}>
        {created && (
          <Link href={assignmentHref(created.id, "settings")} className="ml-1 text-primary-700 hover:underline dark:text-primary-300">
            Mở bản nháp
          </Link>
        )}
      </ActionStatus>
    </form>
  );
}
