import { cn } from "@/lib/utils";
import type { AttentionBin } from "@/types/study-session-analytics";
import {
  FOCUS_STATE_META,
  calibrationBadge,
  isCameraOff,
  stateDistribution,
} from "./session-analytics-math";

const BADGE_TONE = {
  good: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  mid: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  low: "bg-red-500/10 text-red-700 dark:text-red-400",
  muted: "bg-muted text-muted-foreground",
};

/** Thanh xếp chồng phân bố thời gian theo trạng thái và huy hiệu độ tin cậy hiệu chuẩn. */
export function SessionStateDistribution({ bins }: { bins: AttentionBin[] }) {
  // Chưa có bin nào (chỉ có quiz): không có gì để phân bố, và huy hiệu "độ tin cậy thấp" sẽ gây hiểu lầm.
  if (bins.length === 0) return null;
  const distribution = stateDistribution(bins);
  const total = distribution.reduce((sum, d) => sum + d.seconds, 0);
  const badge = calibrationBadge(bins, isCameraOff(bins));
  const summary = distribution.map((d) => `${FOCUS_STATE_META[d.state].label} ${d.percent}%`).join(", ");
  return (
    <section aria-label="Phân bố trạng thái tập trung" className="rounded-2xl border border-border/70 bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Phân bố trạng thái</h3>
          <p className="mt-1 text-sm text-muted-foreground">Tỷ lệ thời gian theo từng trạng thái tập trung</p>
        </div>
        <span
          data-testid="calibration-badge"
          title={badge.detail}
          className={cn("rounded-full px-3 py-1 text-xs font-medium", BADGE_TONE[badge.tone])}
        >
          {badge.label}
        </span>
      </div>
      <div role="img" aria-label={summary} className="mt-4 flex h-4 w-full overflow-hidden rounded-full bg-muted">
        {distribution
          .filter((d) => d.seconds > 0)
          .map((d) => (
            <div
              key={d.state}
              data-testid={`state-segment-${d.state}`}
              style={{ width: `${(d.seconds / total) * 100}%`, backgroundColor: FOCUS_STATE_META[d.state].color }}
            />
          ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {distribution.map((d) => (
          <li key={d.state} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: FOCUS_STATE_META[d.state].color }} aria-hidden="true" />
            <span>{FOCUS_STATE_META[d.state].label}</span>
            <strong className="tabular-nums">{d.percent}%</strong>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{badge.detail}</p>
    </section>
  );
}
