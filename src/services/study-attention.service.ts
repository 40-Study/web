import { api } from "@/lib/api-client";
import type { AttentionBin } from "@/lib/attention-bins";
import type { StudyScope } from "@/services/study-assist.service";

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

const aiNotesPath = (roomName: string) =>
  `/study-assist/rooms/${encodeURIComponent(roomName)}/ai-notes`;

function readEnabled(body: unknown): boolean {
  const wrapped = body as { data?: { enabled?: unknown }; enabled?: unknown } | null;
  return (wrapped?.data?.enabled ?? wrapped?.enabled) === true;
}

/** Room-wide server note-taking switch (the backend mirrors it into the LiveKit room metadata `ai_notes`). */
export const roomAiNotesService = {
  get: (roomName: string) => api.get(aiNotesPath(roomName)).then((r) => readEnabled(r.data)),
  /** Only the teacher or host may call this. */
  set: (roomName: string, enabled: boolean) =>
    api.post(aiNotesPath(roomName), { enabled }).then((r) => readEnabled(r.data) || enabled),
};
