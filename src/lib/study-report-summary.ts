import type { StudyReport } from "@/services/study-assist.service";

export function summarizeStudyReports(reports: StudyReport[]) {
  const learners = reports.filter((r) => r.answered > 0 || r.observed_seconds > 0);
  const average = (values: (number | null)[]) => {
    const known = values.filter((v): v is number => v !== null);
    return known.length ? Math.round(known.reduce((s, v) => s + v, 0) / known.length) : null;
  };
  const timeline = new Map<
    number,
    { start: number; seconds: number; onTab: number; pauses: number; rewinds: number }
  >();
  const questions = new Map<
    string,
    { title: string; start: number; answered: number; correct: number; timeouts: number }
  >();
  for (const report of learners) {
    for (const [time, bin] of Object.entries(report.timeline ?? {})) {
      const start = Number(time);
      const existing = timeline.get(start) ?? {
        start,
        seconds: 0,
        onTab: 0,
        pauses: 0,
        rewinds: 0,
      };
      existing.seconds += bin.seconds;
      existing.onTab += bin.on_tab_seconds;
      existing.pauses += bin.pauses;
      existing.rewinds += bin.rewinds;
      timeline.set(start, existing);
    }
    for (const result of report.results) {
      const key = result.question.question;
      const q = questions.get(key) ?? {
        title: key,
        start: result.question.source_start,
        answered: 0,
        correct: 0,
        timeouts: 0,
      };
      q.answered++;
      if (result.correct) q.correct++;
      if (result.timed_out) q.timeouts++;
      questions.set(key, q);
    }
  }
  const points = [...timeline.values()]
    .sort((a, b) => a.start - b.start)
    .map((p) => ({ ...p, presence: p.seconds ? Math.round((100 * p.onTab) / p.seconds) : null }));
  const observed = points.reduce((s, p) => s + p.seconds, 0);
  const onTab = points.reduce((s, p) => s + p.onTab, 0);
  const answered = learners.reduce((s, r) => s + r.answered, 0);
  const timedOut = learners.reduce((s, r) => s + r.timed_out, 0);
  return {
    learners: learners.length,
    comprehension: average(learners.map((r) => r.comprehension_score)),
    response: answered ? Math.round((100 * (answered - timedOut)) / answered) : null,
    presence: observed >= 60 ? Math.round((100 * onTab) / observed) : null,
    needsReview: learners.filter(
      (r) => r.comprehension_score !== null && r.comprehension_score < 60
    ).length,
    answered,
    correct: learners.reduce((s, r) => s + r.correct, 0),
    timedOut,
    rewinds: points.reduce((s, p) => s + p.rewinds, 0),
    pauses: points.reduce((s, p) => s + p.pauses, 0),
    points,
    topics: [...questions.values()]
      .map((q) => ({ ...q, accuracy: Math.round((100 * q.correct) / q.answered) }))
      .sort((a, b) => a.accuracy - b.accuracy),
  };
}
