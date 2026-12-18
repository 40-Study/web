"use client";

/**
 * A4 "Chấm nhanh" (ưu tiên 2): hàng chờ bài nộp của một bài tập bên trái (roster theo đúng trạng thái đang lọc, nạp thêm từng
 * trang); bên phải là code + kết quả từng test của bài nộp mới nhất, ô điểm (thang 10, gợi ý từ máy chấm) và nhận xét.
 * "Lưu & chốt" ghi điểm vào sổ điểm lớp, chốt luôn, rồi sang bài kế.
 *
 * Phím tắt: J / K bài sau / trước (khi không gõ trong ô nhập, không mở danh sách chọn / hộp thoại), Ctrl/⌘ + Enter lưu &
 * sang bài kế khi tiêu điểm đang ở trong khung chấm.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OptionSelect } from "@/components/common/option-select";
import { getErrorMessage } from "@/lib/error-messages";
import { formatScoreInput } from "@/lib/format-score-vi";
import { submissionVerdictLabel } from "@/lib/live-submission-verdict";
import { isQuizLanguage } from "@/lib/quiz-submission-review";
import { GRADE_MAX_SCORE, isManualOnlyLanguage, machineScoreToTen, parseScoreInput, submissionText } from "@/lib/submission-grading";
import { useAssignmentRosterPages, useSaveFinalGrade } from "@/hooks/queries/use-assignment-manage";
import { useSubmission } from "@/hooks/queries/use-submissions";
import { useStudentGrades } from "@/hooks/queries/use-grades";
import type { RosterRow, RosterStateFilter, TeacherAssignmentRef } from "@/services/assignment-manage.service";
import { ActionStatus } from "./assignment-actions";
import { QuizSubmissionReview } from "./quiz-submission-review";
import {
  ROSTER_STATE_LABEL,
  assignmentHref,
  formatMachineScore,
  formatShortDateTime,
  studentHref,
} from "./assignment-manage-format";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

export type QueueFilter = Extract<RosterStateFilter, "awaiting_finalization" | "needs_manual_grading" | "finalized" | "submitted">;

const COMMENT_TEMPLATES = ["Thiếu trường hợp biên.", "Độ phức tạp còn cao, thử cách tối ưu hơn.", "Bài làm tốt."];

/** Điểm gợi ý thang 10 từ điểm máy chấm; bài cần chấm tay / chưa có kết quả thì không gợi ý. */
export function suggestedScore(row: RosterRow): number | null {
  if (row.state !== "awaiting_finalization" && row.state !== "finalized") return null;
  if (!row.latest_submission) return null;
  // Bài tự luận đã chấm tay (chờ chốt) có điểm máy chấm 0 giả: không gợi ý.
  if (isManualOnlyLanguage(row.latest_submission.language)) return null;
  return machineScoreToTen(row.latest_submission.score);
}

/** Phím tắt không chạy khi đang gõ, đang mở danh sách chọn (listbox/option/combobox) hay đang ở trong một hộp thoại. */
function ignoreShortcut(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== "function") return false;
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable) return true;
  return !!el.closest('[role="listbox"],[role="option"],[role="combobox"],[role="dialog"],[role="alertdialog"]');
}

interface QuickGradeProps {
  assignment: TeacherAssignmentRef;
  initialStudentId?: string | null;
}

export function QuickGrade({ assignment, initialStudentId }: QuickGradeProps) {
  // Mở thẳng một học viên (?student=): xem trong mọi bài đã nộp để chắc chắn có người đó.
  const [filter, setFilter] = useState<QueueFilter>(initialStudentId ? "submitted" : "awaiting_finalization");
  const pages = useAssignmentRosterPages(assignment.id, filter);
  const save = useSaveFinalGrade();
  const [currentId, setCurrentId] = useState<string | null>(initialStudentId ?? null);
  const [status, setStatus] = useState<string | null>(null);
  // Điểm vừa POST ở lần lưu trước (bước chốt lỗi): lần thử lại PUT vào đúng điểm này, không tạo điểm thứ hai.
  const [created, setCreated] = useState<Record<string, { id: string; max: number }>>({});
  // Học viên vừa lưu: khoá nút lưu tới khi roster tải lại (tránh bấm hai lần tạo hai điểm).
  const [awaitingRefresh, setAwaitingRefresh] = useState<Set<string>>(new Set());
  const navigatedRef = useRef(false);
  const autoSwitchedRef = useRef(false);

  const rows = useMemo(() => pages.data?.pages.flatMap((p) => p.items) ?? [], [pages.data]);
  const counts = pages.data?.pages[0]?.counts ?? {};

  useEffect(() => {
    setAwaitingRefresh(new Set());
  }, [pages.dataUpdatedAt]);

  // Không còn bài chờ chốt nhưng còn bài cần chấm tay (tự luận): chuyển sang hàng chờ chấm tay một lần.
  useEffect(() => {
    if (autoSwitchedRef.current || !pages.data || filter !== "awaiting_finalization") return;
    autoSwitchedRef.current = true;
    if (rows.length === 0 && (counts.needs_manual_grading ?? 0) > 0) setFilter("needs_manual_grading");
  }, [pages.data, filter, rows.length, counts.needs_manual_grading]);

  const current = rows.find((r) => r.student_id === currentId) ?? rows[0] ?? null;
  const index = current ? rows.findIndex((r) => r.student_id === current.student_id) : -1;

  const select = useCallback((id: string | null) => {
    navigatedRef.current = true;
    setCurrentId(id);
  }, []);

  const go = useCallback(
    (delta: number) => {
      if (rows.length === 0) return;
      const nextIndex = index < 0 ? 0 : Math.min(rows.length - 1, Math.max(0, index + delta));
      select(rows[nextIndex].student_id);
    },
    [rows, index, select]
  );

  if (pages.isLoading) return <SectionSkeleton kind="list" label="Đang tải hàng chờ" />;
  if (pages.error)
    return (
      <p role="alert" className="py-10 text-center text-sm text-muted-foreground">
        {getErrorMessage(pages.error, "Không tải được hàng chờ chấm")}
      </p>
    );

  const filterOptions: { value: QueueFilter; label: string }[] = [
    { value: "awaiting_finalization", label: `Chờ chốt (${counts.awaiting_finalization ?? 0})` },
    { value: "needs_manual_grading", label: `Cần chấm tay (${counts.needs_manual_grading ?? 0})` },
    { value: "finalized", label: `Đã chốt (${counts.finalized ?? 0})` },
    { value: "submitted", label: `Tất cả đã nộp (${counts.submitted ?? 0})` },
  ];
  const total = pages.data?.pages[0]?.total ?? rows.length;
  const createdForCurrent = current ? created[current.student_id] : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <nav aria-label="Hàng chờ chấm" className="space-y-3">
        <div>
          <Label htmlFor="queue-filter" className="mb-2 block">
            Lọc hàng chờ
          </Label>
          <OptionSelect
            id="queue-filter"
            value={filter}
            onValueChange={(v) => {
              setFilter(v as QueueFilter);
              setCurrentId(null);
            }}
            options={filterOptions}
          />
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Không còn bài nào trong hàng chờ này.</p>
        ) : (
          <ul className="max-h-[60vh] divide-y overflow-y-auto border-y">
            {rows.map((row) => {
              const active = row.student_id === current?.student_id;
              const sub = row.latest_submission;
              return (
                <li key={row.student_id}>
                  <Button
                    variant="ghost"
                    aria-current={active ? "true" : undefined}
                    onClick={() => select(row.student_id)}
                    className={`h-auto w-full justify-between rounded-none px-2 py-2 text-left text-sm font-normal ${active ? "bg-muted font-medium" : ""}`}
                  >
                    <span className="truncate">{row.student_name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {row.state === "finalized"
                        ? "Đã chốt"
                        : sub && sub.total_test_cases > 0
                          ? `${sub.test_cases_passed}/${sub.total_test_cases}`
                          : ROSTER_STATE_LABEL[row.state]}
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {pages.hasNextPage && (
          <Button size="sm" variant="outline" className="w-full" onClick={() => void pages.fetchNextPage()} isLoading={pages.isFetchingNextPage}>
            Tải thêm ({rows.length}/{total})
          </Button>
        )}
        <p className="text-xs text-muted-foreground">J / K: bài sau / trước · Ctrl + Enter: lưu &amp; sang bài kế</p>
      </nav>

      <div className="min-w-0 space-y-4">
        <ActionStatus message={status} />
        {current ? (
          <GradePanel
            key={current.student_id}
            assignment={assignment}
            row={current}
            position={index >= 0 ? `${index + 1}/${total}` : null}
            focusOnMount={navigatedRef.current}
            gradeId={current.grade?.id ?? createdForCurrent?.id}
            gradeMax={current.grade?.max_score ?? createdForCurrent?.max}
            saving={save.isPending}
            locked={awaitingRefresh.has(current.student_id)}
            onPrev={() => go(-1)}
            onNext={() => go(1)}
            onSave={({ scoreOnTen, feedback, useFinalize }) => {
              if (!assignment.class_id) {
                toast.error("Bài tập chưa gắn lớp nên chưa có sổ điểm để lưu điểm.");
                return;
              }
              const student = current;
              const nextId = rows[index + 1]?.student_id ?? rows[index - 1]?.student_id ?? null;
              const gradeId = student.grade?.id ?? created[student.student_id]?.id;
              save.mutate(
                {
                  assignmentId: assignment.id,
                  assignmentTitle: assignment.title,
                  assignmentType: assignment.type,
                  classId: assignment.class_id,
                  studentId: student.student_id,
                  gradeId,
                  gradeMaxScore: student.grade?.max_score ?? created[student.student_id]?.max,
                  scoreOnTen,
                  feedback,
                  useFinalize,
                  onCreated: (id, max) => setCreated((prev) => ({ ...prev, [student.student_id]: { id, max } })),
                },
                {
                  onSuccess: () => {
                    const message = `Đã lưu và chốt điểm ${formatScoreInput(scoreOnTen)}/10 cho ${student.student_name}.`;
                    toast.success(message);
                    setStatus(message);
                    setAwaitingRefresh((prev) => new Set(prev).add(student.student_id));
                    if (filter === "finalized" || filter === "submitted") go(1);
                    else select(nextId);
                  },
                  onError: (error) => {
                    const message = getErrorMessage(error, "Không lưu được điểm");
                    toast.error(message);
                    setStatus(message);
                  },
                }
              );
            }}
          />
        ) : (
          <div className="py-10 text-center">
            <p className="font-medium">Đã chấm xong hàng chờ.</p>
            <Button variant="link" asChild>
              <Link href={assignmentHref(assignment.id, "submissions")}>Về danh sách bài nộp</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

interface GradePanelProps {
  assignment: TeacherAssignmentRef;
  row: RosterRow;
  position: string | null;
  focusOnMount: boolean;
  gradeId?: string;
  gradeMax?: number;
  saving: boolean;
  locked: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSave: (input: { scoreOnTen: number; feedback?: string; useFinalize: boolean }) => void;
}

function GradePanel({ assignment, row, position, focusOnMount, gradeId, gradeMax, saving, locked, onPrev, onNext, onSave }: GradePanelProps) {
  const sub = row.latest_submission;
  const detail = useSubmission(sub?.id ?? "");
  const isQuiz = isQuizLanguage(sub?.language);
  // Nhận xét đã lưu: roster không trả, nên đọc điểm của học viên trong lớp và lấy đúng bản ghi của bài này.
  const studentGrades = useStudentGrades(gradeId ? assignment.class_id ?? "" : "", row.student_id);
  const savedFeedback = useMemo(() => {
    const g = studentGrades.data?.find((x) => x.id === gradeId) ?? studentGrades.data?.find((x) => x.assignment_id === assignment.id);
    return g?.feedback ?? "";
  }, [studentGrades.data, gradeId, assignment.id]);

  const suggestion = suggestedScore(row);
  const suggestionText = suggestion !== null ? formatScoreInput(suggestion) : "";
  const [scoreText, setScoreText] = useState(() => {
    if (row.grade && !row.grade.auto_zero) {
      const max = row.grade.max_score > 0 ? row.grade.max_score : GRADE_MAX_SCORE;
      return formatScoreInput(Math.round(((row.grade.score * GRADE_MAX_SCORE) / max) * 100) / 100);
    }
    return suggestionText;
  });
  const [feedback, setFeedback] = useState("");
  const [feedbackTouched, setFeedbackTouched] = useState(false);
  const [scoreError, setScoreError] = useState<string | undefined>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  // Đổ nhận xét đã lưu khi tải xong, nếu giảng viên chưa gõ gì.
  useEffect(() => {
    if (!feedbackTouched && savedFeedback) setFeedback(savedFeedback);
  }, [savedFeedback, feedbackTouched]);

  // Chỉ chuyển tiêu điểm khi giảng viên sang bài khác (không cướp tiêu điểm lúc mới mở trang).
  useEffect(() => {
    if (focusOnMount) headingRef.current?.focus();
  }, [focusOnMount]);

  const disabled = saving || locked;

  const submit = useCallback(() => {
    if (disabled) return;
    const parsed = parseScoreInput(scoreText, GRADE_MAX_SCORE);
    if (!parsed.ok) {
      setScoreError(parsed.message);
      return;
    }
    setScoreError(undefined);
    const trimmed = feedback.trim();
    const feedbackChanged = trimmed !== savedFeedback.trim();
    const useFinalize =
      !gradeId && row.state === "awaiting_finalization" && scoreText.trim() === suggestionText && suggestionText !== "" && trimmed === "";
    onSave({ scoreOnTen: parsed.value, feedback: feedbackChanged ? trimmed : undefined, useFinalize });
  }, [disabled, scoreText, feedback, savedFeedback, gradeId, row.state, suggestionText, onSave]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        if (!panelRef.current?.contains(document.activeElement)) return;
        e.preventDefault();
        submit();
        return;
      }
      if (ignoreShortcut(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "j" || e.key === "J") onNext();
      if (e.key === "k" || e.key === "K") onPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit, onNext, onPrev]);

  const tests = detail.data?.tests;
  const compileOutput = detail.data?.compile_output;

  return (
    <article ref={panelRef} aria-labelledby="quick-grade-student" className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="quick-grade-student" ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
            <Link href={studentHref(row.student_id)} className="hover:underline">
              {row.student_name}
            </Link>
          </h2>
          <p className="text-sm text-muted-foreground">
            {[
              sub && `Nộp ${formatShortDateTime(sub.submitted_at)}`,
              row.attempts > 1 && `lần nộp ${row.attempts}`,
              isQuiz ? "trắc nghiệm" : sub?.language,
              sub?.is_late && "nộp muộn",
              position && `bài ${position}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onPrev} aria-label="Bài trước (K)">
            Trước
          </Button>
          <Button size="sm" variant="outline" onClick={onNext} aria-label="Bài sau (J)">
            Sau
          </Button>
        </div>
      </header>

      <section aria-labelledby="quick-grade-code">
        <h3 id="quick-grade-code" className="mb-1 text-sm font-medium">
          Bài làm
        </h3>
        {isQuiz && detail.data ? (
          <QuizSubmissionReview assignmentId={assignment.id} code={detail.data.code} />
        ) : (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 text-xs" data-testid="quick-grade-code">
            {!sub ? "(chưa nộp bài)" : detail.isLoading ? "Đang tải bài làm…" : detail.data ? submissionText(detail.data) || "(bài nộp trống)" : "(không tải được nội dung bài nộp)"}
          </pre>
        )}
      </section>

      {sub && isQuiz && (
        <p className="text-sm font-medium" data-testid="quick-grade-quiz-result">
          Kết quả trắc nghiệm: {sub.test_cases_passed}/{sub.total_test_cases} câu đúng · điểm tự động {formatMachineScore(sub.score)}
        </p>
      )}

      {sub && !isQuiz && (sub.total_test_cases > 0 || compileOutput) && (
        <section aria-labelledby="quick-grade-tests">
          <h3 id="quick-grade-tests" className="mb-1 text-sm font-medium">
            Kết quả test: {submissionVerdictLabel(sub.verdict)}
            {sub.total_test_cases > 0 && ` · ${sub.test_cases_passed}/${sub.total_test_cases} đạt`} · máy chấm {formatMachineScore(sub.score)}
          </h3>
          {compileOutput && (
            <pre className="mb-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border p-2 text-xs">{compileOutput}</pre>
          )}
          {tests && tests.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Test</TableHead>
                  <TableHead>Kết quả</TableHead>
                  <TableHead className="text-right">Thời gian</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tests.map((t) => (
                  <TableRow key={t.number}>
                    <TableCell>
                      {t.number}
                      {t.hidden ? " (ẩn)" : ""}
                    </TableCell>
                    <TableCell>{submissionVerdictLabel(t.status)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.execution_time_ms !== undefined ? `${t.execution_time_ms} ms` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      )}

      <section aria-labelledby="quick-grade-form" className="space-y-3 border-t pt-4">
        <h3 id="quick-grade-form" className="text-sm font-medium">
          Chấm điểm
        </h3>
        {row.grade?.is_final && <p className="text-sm text-muted-foreground">Điểm này đã chốt. Lưu lại sẽ sửa điểm đã chốt.</p>}
        <div className="max-w-xs">
          <Input
            label="Điểm (thang 10)"
            inputMode="decimal"
            value={scoreText}
            onChange={(e) => setScoreText(e.target.value)}
            error={scoreError}
            helperText={
              suggestion !== null
                ? `${isQuiz ? "Điểm trắc nghiệm gợi ý" : "Máy chấm gợi ý"}: ${formatScoreInput(suggestion)}`
                : "Bài cần chấm tay, không có điểm máy chấm."
            }
          />
        </div>
        <Textarea
          label="Nhận xét cho học viên"
          rows={3}
          value={feedback}
          onChange={(e) => {
            setFeedbackTouched(true);
            setFeedback(e.target.value);
          }}
        />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Mẫu nhanh:</span>
          {COMMENT_TEMPLATES.map((t) => (
            <Button
              key={t}
              size="sm"
              variant="ghost"
              className="h-8 px-2"
              onClick={() => {
                setFeedbackTouched(true);
                setFeedback((f) => (f ? `${f} ${t}` : t));
              }}
            >
              {t}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={submit} isLoading={saving} disabled={locked}>
            Lưu &amp; chốt, sang bài kế
          </Button>
          <Button variant="outline" onClick={onNext} disabled={saving}>
            Bỏ qua bài này
          </Button>
        </div>
        {locked && <p className="text-xs text-muted-foreground">Đã lưu, đang cập nhật hàng chờ…</p>}
      </section>
    </article>
  );
}
