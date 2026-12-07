"use client";

import { Badge } from "@/components/ui/badge";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { BAND_BADGE, BAND_LABEL, KEY_MOMENT_LABEL, SOURCE_LABEL, scoreParts } from "@/lib/session-evaluation-display";
import type { SessionEvaluationDetail, SessionEvaluationScope } from "@/services/session-evaluation.service";

function BulletSection({ title, items }: { title: string; items?: string[] | null }) {
  if (!items || items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {items.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
    </section>
  );
}

/** Nội dung một nhận xét sau buổi học: điểm tổng + thành phần, nhận xét của AI, điểm mạnh/cần cải thiện, bước tiếp theo. */
export function SessionEvaluationDetailView({ detail, scope }: { detail: SessionEvaluationDetail; scope: SessionEvaluationScope }) {
  const ai = detail.ai_analysis;
  const parts = scoreParts(detail);
  const nextSteps = scope.kind === "parent" ? ai.parent_action_items : ai.student_next_steps;
  return (
    <div className="space-y-4" data-testid="session-evaluation-detail">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Badge variant={BAND_BADGE[detail.performance_band] ?? "default"}>{BAND_LABEL[detail.performance_band] ?? detail.performance_band}</Badge>
        <span>{SOURCE_LABEL[detail.source_type] ?? detail.source_type}</span>
        <span>· {formatVnDateTime(detail.session_started_at)}</span>
        {detail.context_title && <span>· {detail.context_title}</span>}
      </div>

      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <p className="text-3xl font-bold text-foreground">
          {detail.overall_score}
          <span className="text-base font-medium text-muted-foreground">/100</span>
        </p>
        {parts.map((p) => (
          <p key={p.label} className="text-sm text-muted-foreground">
            {p.label}: <span className="font-medium text-foreground">{p.value}</span>
          </p>
        ))}
      </div>
      {detail.grades_hidden && (
        <p className="text-xs text-muted-foreground">Con chưa cấp quyền xem điểm số nên điểm hiểu bài và kết quả câu hỏi kiểm tra được ẩn.</p>
      )}

      {ai.headline && <p className="font-medium text-foreground">{ai.headline}</p>}
      {ai.summary && <p className="whitespace-pre-line text-sm text-muted-foreground">{ai.summary}</p>}
      <BulletSection title="Điểm mạnh" items={ai.strengths} />
      <BulletSection title="Cần cải thiện" items={ai.areas_to_improve} />
      <BulletSection title={scope.kind === "parent" ? "Gợi ý cho phụ huynh" : "Bước tiếp theo cho bạn"} items={nextSteps} />
      {ai.key_moments && ai.key_moments.length > 0 && (
        <section aria-label="Khoảnh khắc đáng chú ý">
          <h3 className="text-sm font-semibold text-foreground">Khoảnh khắc đáng chú ý</h3>
          <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
            {ai.key_moments.map((m, i) => (
              <li key={i}>
                <span className="font-medium text-foreground">{m.timestamp_label}</span> · {KEY_MOMENT_LABEL[m.kind] ?? m.kind}: {m.description}
              </li>
            ))}
          </ul>
        </section>
      )}
      {detail.parent_note && (
        <section aria-label="Lời nhắn của phụ huynh" className="rounded-xl bg-muted/50 p-3 text-sm">
          <h3 className="font-semibold text-foreground">Lời nhắn của phụ huynh</h3>
          <p className="mt-1 whitespace-pre-line text-muted-foreground">{detail.parent_note}</p>
        </section>
      )}
    </div>
  );
}
