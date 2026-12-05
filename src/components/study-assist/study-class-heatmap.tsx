import { studyTimestamp } from "@/lib/study-assist";
import type { StudyReport } from "@/services/study-assist.service";

/** Mỗi ô heatmap là 1 phút bài học; timeline báo cáo vẫn lưu theo mốc 30 giây nên gộp lại theo phút. */
export const HEATMAP_BIN_SECONDS = 60;
const minuteOf = (seconds: number) => Math.floor(seconds / HEATMAP_BIN_SECONDS) * HEATMAP_BIN_SECONDS;

export function StudyClassHeatmap({ reports }: { reports: StudyReport[] }) {
  const bins = new Map<
    number,
    {
      seconds: number;
      onTab: number;
      pauses: number;
      rewinds: number;
      wrong: number;
      answered: number;
    }
  >();
  const get = (start: number) => {
    let bin = bins.get(start);
    if (!bin) {
      bin = { seconds: 0, onTab: 0, pauses: 0, rewinds: 0, wrong: 0, answered: 0 };
      bins.set(start, bin);
    }
    return bin;
  };
  for (const report of reports) {
    for (const [time, sample] of Object.entries(report.timeline ?? {})) {
      const bin = get(minuteOf(Number(time)));
      bin.seconds += sample.seconds;
      bin.onTab += sample.on_tab_seconds;
      bin.pauses += sample.pauses;
      bin.rewinds += sample.rewinds;
    }
    for (const result of report.results) {
      const bin = get(minuteOf(result.question.source_start));
      bin.answered++;
      if (!result.correct) bin.wrong++;
    }
  }
  if (!bins.size) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-4 sm:p-6" data-testid="class-heatmap">
      <h3 className="font-semibold">Heatmap lớp theo phút</h3>
      <p className="text-sm text-muted-foreground">
        Mỗi ô là 1 phút bài học của cả lớp. Tỷ lệ ở tab dựa trên tín hiệu thiết bị, không xác nhận người học
        có nhìn màn hình.
      </p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {[...bins]
          .sort(([a], [b]) => a - b)
          .map(([start, bin]) => {
            const percent = bin.seconds >= 15 ? Math.round((100 * bin.onTab) / bin.seconds) : null;
            const label = `${studyTimestamp(start)}: ${percent === null ? "chưa đủ tín hiệu" : `${percent}% thời gian ở tab`}; ${bin.pauses} dừng; ${bin.rewinds} xem lại; ${bin.wrong}/${bin.answered} câu sai hoặc hết giờ`;
            return (
              <div
                key={start}
                title={label}
                aria-label={label}
                className={`rounded-lg border p-2 text-center text-sm ${percent !== null && percent < 70 ? "border-amber-300 bg-amber-50 text-amber-900" : "bg-muted/50"}`}
              >
                <p className="font-mono">{studyTimestamp(start)}</p>
                <p className="mt-1 font-semibold">{percent === null ? "—" : `${percent}%`}</p>
                <p className="mt-1 text-xs">{bin.rewinds} xem lại</p>
              </div>
            );
          })}
      </div>
      <p className="text-sm text-muted-foreground">
        Dừng và xem lại giúp xác định kiến thức cần ôn, không bị tính là lỗi.
      </p>
    </section>
  );
}
