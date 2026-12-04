import { api } from "@/lib/api-client";

type R<T> = { message: string; data: T };

export const sessionEvaluationNoteService = {
  /** POST /parent/children/:childId/session-evaluations/:evalId/note — phụ huynh ghi chú vào đánh giá buổi học của con. */
  saveParentNote: (childId: string, evaluationId: string, note: string) =>
    api
      .post<R<unknown>>(
        `/parent/children/${encodeURIComponent(childId)}/session-evaluations/${encodeURIComponent(evaluationId)}/note`,
        { note }
      )
      .then((r) => r.data.data),
};
