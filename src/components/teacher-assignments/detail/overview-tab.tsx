"use client";

/**
 * Tab "Tổng quan" của chi tiết bài: số liệu viết liền trong câu, phân bố điểm, test sai nhiều nhất, cảnh báo chất lượng.
 * Phần chấm tự động chỉ có nghĩa với bài chấm được: bài tự luận không có (giảng viên chấm tay), bài trắc nghiệm có điểm
 * nhưng không có "test", bài code có đủ.
 */

import { submissionVerdictLabel } from "@/lib/live-submission-verdict";
import { formatScoreVi } from "@/lib/format-score-vi";
import { machineScoreToTen } from "@/lib/submission-grading";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AssignmentKind, AssignmentStats } from "@/services/assignment-manage.service";

function Figure({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <span>
      <strong className="text-2xl font-semibold text-foreground tabular-nums">{value}</strong>{" "}
      <span className="text-muted-foreground">{label}</span>
    </span>
  );
}

export function OverviewTab({ stats, kind = "code" }: { stats: AssignmentStats; kind?: AssignmentKind }) {
  const autoGraded = kind !== "essay";
  const maxBucket = Math.max(1, ...stats.score_distribution.map((b) => b.count));
  const verdicts = Object.entries(stats.verdict_breakdown ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="space-y-8">
      <section aria-labelledby="overview-figures">
        <h2 id="overview-figures" className="sr-only">
          Số liệu chính
        </h2>
        <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Figure value={`${formatScoreVi(stats.submit_rate)}%`} label={`đã nộp (${stats.submitted_count}/${stats.student_count})`} />
          {kind === "code" && (
            <Figure value={`${formatScoreVi(stats.accepted_rate)}%`} label={`Accepted (${stats.accepted_count}/${stats.graded_count} bài đã chấm)`} />
          )}
          {autoGraded && (
            <Figure
              value={stats.average_score != null ? `${formatScoreVi(machineScoreToTen(stats.average_score))}/10` : "—"}
              label={kind === "code" ? "điểm máy chấm trung bình (thang 10)" : "điểm trắc nghiệm trung bình (thang 10)"}
            />
          )}
          <Figure value={stats.awaiting_finalization_count} label="chờ chốt điểm" />
          <Figure value={stats.finalized_count} label="đã chốt" />
          {stats.late_count > 0 && <Figure value={stats.late_count} label="nộp muộn" />}
        </p>
        {autoGraded && verdicts.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            Kết quả chấm: {verdicts.map(([v, n]) => `${submissionVerdictLabel(v)} ${n}`).join(" · ")}
          </p>
        )}
      </section>

      {stats.quality_warnings.length > 0 && (
        <section aria-labelledby="overview-warnings">
          <h2 id="overview-warnings" className="border-b pb-2 text-base font-semibold">
            Cảnh báo về đề
          </h2>
          <ul className="divide-y">
            {stats.quality_warnings.map((w) => (
              <li key={`${w.code}-${w.test_number ?? ""}`} className="py-2 text-sm">
                {w.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      {autoGraded && (
        <div className="grid gap-8 lg:grid-cols-2">
          <section aria-labelledby="overview-distribution">
            <h2 id="overview-distribution" className="border-b pb-2 text-base font-semibold">
              {kind === "code" ? "Phân bố điểm máy chấm (thang 10)" : "Phân bố điểm trắc nghiệm (thang 10)"}
            </h2>
            {stats.graded_count === 0 ? (
              <p className="py-3 text-sm text-muted-foreground">Chưa có bài nào được chấm tự động.</p>
            ) : (
              <Table className="mt-2 text-sm">
                <TableCaption className="sr-only">Số học viên theo khoảng điểm tự động (thang 10), bài nộp mới nhất</TableCaption>
                <TableHeader className="sr-only">
                  <TableRow>
                    <TableHead scope="col">Khoảng điểm</TableHead>
                    <TableHead scope="col">Số học viên</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.score_distribution.map((b) => (
                    <TableRow key={b.from} className="border-0 hover:bg-transparent">
                      <TableHead scope="row" className="h-auto w-20 py-1 pl-0 pr-3 font-normal tabular-nums">
                        {formatScoreVi(b.from / 10)}–{formatScoreVi(Math.min(10, (b.from + 10) / 10))}
                      </TableHead>
                      <TableCell className="py-1">
                        <span className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-3 rounded-sm bg-primary/70"
                            style={{ width: `${(b.count / maxBucket) * 100}%`, minWidth: b.count > 0 ? 4 : 0 }}
                          />
                          <span className="tabular-nums">{b.count}</span>
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>

          {kind === "code" && (
            <section aria-labelledby="overview-failed">
              <h2 id="overview-failed" className="border-b pb-2 text-base font-semibold">
                Test sai nhiều nhất
              </h2>
              {stats.most_failed_tests.length === 0 ? (
                <p className="py-3 text-sm text-muted-foreground">Chưa có dữ liệu test.</p>
              ) : (
                <ul className="divide-y">
                  {stats.most_failed_tests.map((t) => (
                    <li key={t.number} className="flex justify-between gap-2 py-2 text-sm">
                      <span>
                        Test {t.number}
                        {t.hidden ? " (ẩn)" : ""}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {t.failed_count}/{t.run_count} lượt sai ({formatScoreVi(t.fail_rate)}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
