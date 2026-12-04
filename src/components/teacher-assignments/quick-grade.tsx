"use client";

/**
 * A4 "Chấm nhanh" (ưu tiên 2): hàng chờ bài nộp của một bài tập bên trái; bên phải là code + kết quả từng test, ô điểm
 * (gợi ý từ máy chấm) và nhận xét. "Lưu & chốt" ghi điểm vào sổ điểm lớp, chốt luôn, rồi sang bài kế.
 * Phím tắt: J / K bài sau / trước (khi không gõ trong ô nhập), Ctrl/⌘ + Enter lưu & sang bài kế.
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
import { GRADE_MAX_SCORE, parseScoreInput, submissionText } from "@/lib/submission-grading";
import { useAssignmentRoster, useSaveFinalGrade } from "@/hooks/queries/use-assignment-manage";
import { useSubmissionsByAssignment } from "@/hooks/queries/use-submissions";
import type { RosterRow, TeacherAssignmentRef } from "@/services/assignment-manage.service";
import { ActionStatus } from "./assignment-actions";
import { ROSTER_STATE_LABEL, assignmentHref, formatShortDateTime, studentHref } from "./assignment-manage-format";

type QueueFilter = "pending" | "all" | "finalized";

const PENDING_STATES = new Set(["awaiting_finalization", "needs_manual_grading"]);
const COMMENT_TEMPLATES = ["Thiếu trường hợp biên.", "Độ phức tạp còn cao, thử cách tối ưu hơn.", "Bài làm tốt."];

export function filterQueue(rows: RosterRow[], filter: QueueFilter): RosterRow[] {
  if (filter === "finalized") return rows.filter((r) => r.state === "finalized");
  if (filter === "all") return rows.filter((r) => !!r.latest_submission);
  return rows.filter((r) => PENDING_STATES.has(r.state));
}

/** Điểm gợi ý thang 10 từ điểm máy chấm (0..100, đã trừ phạt nộp muộn); bài cần chấm tay thì không gợi ý. */
export function suggestedScore(row: RosterRow, max = GRADE_MAX_SCORE): number | null {
  if (row.state === "needs_manual_grading" || !row.latest_submission) return null;
  return Math.round((row.latest_submission.score / 100) * max * 10) / 10;
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable || el.getAttribute("role") === "combobox");
}

interface QuickGradeProps {
  assignment: TeacherAssignmentRef;
  initialStudentId?: string | null;
}

export function QuickGrade({ assignment, initialStudentId }: QuickGradeProps) {
  const roster = useAssignmentRoster(assignment.id, "all", 1, 100);
  const submissions = useSubmissionsByAssignment(assignment.id);
  const save = useSaveFinalGrade();
  const [filter, setFilter] = useState<QueueFilter>("pending");
  const [currentId, setCurrentId] = useState<string | null>(initialStudentId ?? null);
  const [status, setStatus] = useState<string | null>(null);

  const allRows = useMemo(() => roster.data?.items ?? [], [roster.data]);
  const queue = useMemo(() => filterQueue(allRows, filter), [allRows, filter]);
  const counts = useMemo(
    () => ({ pending: filterQueue(allRows, "pending").length, all: filterQueue(allRows, "all").length, finalized: filterQueue(allRows, "finalized").length }),
    [allRows]
  );

  // Học viên đang chấm: giữ theo id (không theo vị trí) để danh sách làm mới sau khi chốt không nhảy sai người.
  const current = queue.find((r) => r.student_id === currentId) ?? allRows.find((r) => r.student_id === currentId) ?? queue[0] ?? null;
  const index = current ? queue.findIndex((r) => r.student_id === current.student_id) : -1;

  const go = useCallback(
    (delta: number) => {
      if (queue.length === 0) return;
      const nextIndex = index < 0 ? 0 : Math.min(queue.length - 1, Math.max(0, index + delta));
      setCurrentId(queue[nextIndex].student_id);
    },
    [queue, index]
  );

  const submission = useMemo(
    () => (current?.latest_submission ? submissions.data?.data.find((s) => s.id === current.latest_submission!.id) : undefined),
    [current, submissions.data]
  );

  if (roster.isLoading) return <p className="py-10 text-center text-sm text-muted-foreground">Đang tải hàng chờ…</p>;
  if (roster.error)
    return (
      <p role="alert" className="py-10 text-center text-sm text-muted-foreground">
        {getErrorMessage(roster.error, "Không tải được hàng chờ chấm")}
      </p>
    );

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
            options={[
              { value: "pending", label: `Chờ chốt (${counts.pending})` },
              { value: "all", label: `Tất cả đã nộp (${counts.all})` },
              { value: "finalized", label: `Đã chốt (${counts.finalized})` },
            ]}
          />
        </div>
        {queue.length === 0 ? (
          <p className="text-sm text-muted-foreground">Không còn bài nào trong hàng chờ này.</p>
        ) : (
          <ul className="max-h-[60vh] divide-y overflow-y-auto border-y">
            {queue.map((row) => {
              const active = row.student_id === current?.student_id;
              const sub = row.latest_submission;
              return (
                <li key={row.student_id}>
                  <Button
                    variant="ghost"
                    aria-current={active ? "true" : undefined}
                    onClick={() => setCurrentId(row.student_id)}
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
        <p className="text-xs text-muted-foreground">J / K: bài sau / trước · Ctrl + Enter: lưu &amp; sang bài kế</p>
      </nav>

      <div className="min-w-0 space-y-4">
        <ActionStatus message={status} />
        {current ? (
          <GradePanel
            key={current.student_id}
            assignment={assignment}
            row={current}
            position={index >= 0 ? `${index + 1}/${queue.length}` : null}
            code={submission ? submissionText(submission) : undefined}
            codeLoading={submissions.isLoading}
            tests={submission?.tests}
            compileOutput={submission?.compile_output}
            saving={save.isPending}
            onPrev={() => go(-1)}
            onNext={() => go(1)}
            onSave={(score, feedback, maxScore) => {
              const nextId = queue[index + 1]?.student_id ?? queue[index - 1]?.student_id ?? null;
              if (!assignment.class_id) {
                toast.error("Bài tập chưa gắn lớp nên chưa có sổ điểm để lưu điểm.");
                return;
              }
              save.mutate(
                {
                  assignmentId: assignment.id,
                  assignmentTitle: assignment.title,
                  assignmentType: assignment.type,
                  classId: assignment.class_id,
                  studentId: current.student_id,
                  gradeId: current.grade?.id,
                  score,
                  maxScore,
                  feedback,
                },
                {
                  onSuccess: () => {
                    const message = `Đã lưu và chốt điểm ${formatScoreInput(score)} cho ${current.student_name}.`;
                    toast.success(message);
                    setStatus(message);
                    if (filter === "pending") setCurrentId(nextId);
                    else go(1);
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
  code?: string;
  codeLoading: boolean;
  tests?: { number: number; hidden: boolean; status: string; execution_time_ms?: number; error?: string }[];
  compileOutput?: string;
  saving: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSave: (score: number, feedback: string, maxScore: number) => void;
}

function GradePanel({ row, position, code, codeLoading, tests, compileOutput, saving, onPrev, onNext, onSave }: GradePanelProps) {
  const maxScore = row.grade?.max_score && row.grade.max_score > 0 ? row.grade.max_score : GRADE_MAX_SCORE;
  const suggestion = suggestedScore(row, maxScore);
  const [scoreText, setScoreText] = useState(() =>
    row.grade && !row.grade.auto_zero ? formatScoreInput(row.grade.score) : suggestion !== null ? formatScoreInput(suggestion) : ""
  );
  const [feedback, setFeedback] = useState("");
  const [scoreError, setScoreError] = useState<string | undefined>();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sub = row.latest_submission;

  // Sang bài mới: đưa tiêu điểm về tên học viên để trình đọc màn hình đọc người đang chấm.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const submit = useCallback(() => {
    const parsed = parseScoreInput(scoreText, maxScore);
    if (!parsed.ok) {
      setScoreError(parsed.message);
      return;
    }
    setScoreError(undefined);
    onSave(parsed.value, feedback.trim(), maxScore);
  }, [scoreText, maxScore, feedback, onSave]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (!saving) submit();
        return;
      }
      if (isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "j" || e.key === "J") onNext();
      if (e.key === "k" || e.key === "K") onPrev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submit, onNext, onPrev, saving]);

  return (
    <article aria-labelledby="quick-grade-student" className="space-y-4">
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
              sub?.language,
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
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 text-xs" data-testid="quick-grade-code">
          {codeLoading ? "Đang tải bài làm…" : code || "(không tải được nội dung bài nộp)"}
        </pre>
      </section>

      {sub && (sub.total_test_cases > 0 || compileOutput) && (
        <section aria-labelledby="quick-grade-tests">
          <h3 id="quick-grade-tests" className="mb-1 text-sm font-medium">
            Kết quả test: {submissionVerdictLabel(sub.verdict)}
            {sub.total_test_cases > 0 && ` · ${sub.test_cases_passed}/${sub.total_test_cases} đạt`}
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
        {row.grade?.is_final && (
          <p className="text-sm text-muted-foreground">Điểm này đã chốt. Lưu lại sẽ sửa điểm đã chốt.</p>
        )}
        <div className="max-w-xs">
          <Input
            label={`Điểm (thang ${maxScore})`}
            inputMode="decimal"
            value={scoreText}
            onChange={(e) => setScoreText(e.target.value)}
            error={scoreError}
            helperText={suggestion !== null ? `Máy chấm gợi ý: ${formatScoreInput(suggestion)}` : "Bài cần chấm tay, không có điểm máy chấm."}
          />
        </div>
        <Textarea label="Nhận xét cho học viên" rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Mẫu nhanh:</span>
          {COMMENT_TEMPLATES.map((t) => (
            <Button key={t} size="sm" variant="ghost" className="h-8 px-2" onClick={() => setFeedback((f) => (f ? `${f} ${t}` : t))}>
              {t}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={submit} isLoading={saving}>
            Lưu &amp; chốt, sang bài kế
          </Button>
          <Button variant="outline" onClick={onNext} disabled={saving}>
            Bỏ qua bài này
          </Button>
        </div>
      </section>
    </article>
  );
}
