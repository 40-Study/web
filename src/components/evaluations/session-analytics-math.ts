import type {
  AttentionBin,
  QuizIntervention,
  SessionAnalyticsKpis,
  StudyFocusState,
} from "@/types/study-session-analytics";

/** Một bin tập trung dài 30 giây. */
export const ATTENTION_BIN_SECONDS = 30;

export const FOCUS_STATE_META: Record<StudyFocusState, { label: string; color: string }> = {
  focused: { label: "Tập trung", color: "#10b981" },
  drifting: { label: "Đang xao nhãng", color: "#f59e0b" },
  distracted: { label: "Mất tập trung", color: "#ef4444" },
};

export const FOCUS_STATE_ORDER: StudyFocusState[] = ["focused", "drifting", "distracted"];

/** Buổi không bật camera: mọi bin đều `camera_mode = off` (hoặc KPI ánh nhìn rỗng khi chưa có bin). */
export function isCameraOff(bins: AttentionBin[], kpis?: SessionAnalyticsKpis): boolean {
  if (bins.length) return bins.every((b) => b.camera_mode !== "on");
  return kpis ? kpis.gaze_aligned_pct === null : false;
}

/** Phân bố thời gian theo trạng thái (giây và %), tính theo số bin 30 giây. */
export function stateDistribution(bins: AttentionBin[]) {
  const seconds: Record<StudyFocusState, number> = { focused: 0, drifting: 0, distracted: 0 };
  for (const bin of bins) seconds[bin.state] = (seconds[bin.state] ?? 0) + ATTENTION_BIN_SECONDS;
  const total = FOCUS_STATE_ORDER.reduce((sum, s) => sum + seconds[s], 0);
  return FOCUS_STATE_ORDER.map((state) => ({
    state,
    seconds: seconds[state],
    percent: total ? Math.round((100 * seconds[state]) / total) : 0,
  }));
}

/** Độ tin cậy của phép đo: lấy mức hiệu chuẩn tốt nhất đạt được trong buổi. */
export function calibrationBadge(bins: AttentionBin[], cameraOff: boolean) {
  if (cameraOff) {
    return {
      label: "Không bật camera",
      detail: "Chỉ tính thời gian ở tab và tương tác, không đánh giá ánh nhìn.",
      tone: "muted" as const,
    };
  }
  if (bins.some((b) => b.calibration_quality === "quiz_calibrated")) {
    return { label: "Độ tin cậy cao", detail: "Đã hiệu chuẩn lại bằng câu hỏi kiểm tra.", tone: "good" as const };
  }
  if (bins.some((b) => b.calibration_quality === "initial")) {
    return { label: "Độ tin cậy trung bình", detail: "Chỉ có hiệu chuẩn ban đầu 3 giây.", tone: "mid" as const };
  }
  return { label: "Độ tin cậy thấp", detail: "Chưa hiệu chuẩn góc nhìn.", tone: "low" as const };
}

/** Gộp các bin liên tiếp cùng trạng thái thành một dải màu. */
export function stateRuns(bins: AttentionBin[]) {
  const runs: { start: number; end: number; state: StudyFocusState }[] = [];
  for (const bin of [...bins].sort((a, b) => a.bin_start_sec - b.bin_start_sec)) {
    const last = runs[runs.length - 1];
    const end = bin.bin_start_sec + ATTENTION_BIN_SECONDS;
    if (last && last.state === bin.state && last.end === bin.bin_start_sec) last.end = end;
    else runs.push({ start: bin.bin_start_sec, end, state: bin.state });
  }
  return runs;
}

/** Khái niệm yếu kèm mốc `[MM:SS]` sớm nhất của câu làm sai thuộc khái niệm đó. */
export function weakConcepts(interventions: QuizIntervention[]) {
  const concepts = new Map<string, number | null>();
  for (const qi of interventions) {
    for (const name of qi.weak_concepts ?? []) if (!concepts.has(name)) concepts.set(name, null);
    for (const q of qi.questions ?? []) {
      if (q.is_correct || !q.concept_tag) continue;
      const known = concepts.get(q.concept_tag);
      concepts.set(q.concept_tag, known == null ? q.source_start : Math.min(known, q.source_start));
    }
  }
  return [...concepts].map(([concept, start]) => ({ concept, start }));
}

/**
 * Điểm vẽ đường focus_score. Bin vắng (học viên tạm dừng, mất tín hiệu) được chèn một điểm `null`
 * để đường bị đứt thay vì nối thẳng qua khoảng trống.
 */
export function timelinePoints(bins: AttentionBin[]) {
  const points: { t: number; focus_score: number | null; state: StudyFocusState | null }[] = [];
  for (const bin of [...bins].sort((a, b) => a.bin_start_sec - b.bin_start_sec)) {
    const last = points[points.length - 1];
    if (last && bin.bin_start_sec - last.t > ATTENTION_BIN_SECONDS) {
      points.push({ t: last.t + ATTENTION_BIN_SECONDS, focus_score: null, state: null });
    }
    points.push({ t: bin.bin_start_sec, focus_score: Math.round(bin.focus_score), state: bin.state });
  }
  return points;
}
