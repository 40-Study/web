import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import type { AttentionBin } from "@/lib/attention-bins";
import type { StudyScope } from "@/services/study-assist.service";

/** Quiz set returned by `POST /study-assist/intervention/trigger` (the correct answer is never included). */
export interface InterventionQuizSet {
  id: string;
  issued_at: string;
  deadline: string;
  window_start: number;
  window_end: number;
  questions: {
    id: string;
    question: string;
    options: string[];
    concept_tag: string;
    source_start: number;
    source_end: number;
  }[];
}

/** Extended `/observe` payload: the original fields stay, the bin fields are optional extras. */
export function postAttentionBin(scope: StudyScope, bin: AttentionBin, id: string): Promise<void> {
  const { seconds, ...fields } = bin;
  return api
    .post("/study-assist/observe", {
      ...scope,
      ...fields,
      id,
      position: fields.bin_start_sec,
      seconds,
      on_tab_seconds: Math.min(fields.on_tab_seconds, seconds),
      pauses: 0,
      rewinds: 0,
    })
    .then(() => undefined);
}

/** Resolves to the quiz set, or null when there is nothing to show (204 cooldown/exam/not teachable, 409 already open). */
export async function triggerStudyIntervention(
  scope: StudyScope,
  input: { trigger_sec: number; reason: string }
): Promise<InterventionQuizSet | null> {
  try {
    const res = await api.post<{
      quiz_set?: InterventionQuizSet;
      data?: { quiz_set?: InterventionQuizSet };
    }>("/study-assist/intervention/trigger", { ...scope, ...input });
    if (res.status === 204) return null;
    return res.data?.data?.quiz_set ?? res.data?.quiz_set ?? null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return null;
    throw error;
  }
}
