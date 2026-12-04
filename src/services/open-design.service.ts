import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import { aiGenerateServerErrorMessage } from "@/lib/open-design/ai-unavailable-copy";
import {
  INVALID_ARTIFACT_COPY,
  artifactSchema,
  saveTargetSchema,
  type SaveTarget,
  type OutputKind,
  type SourceDocument,
  type TeachingArtifact,
} from "@/lib/open-design/project";
export interface DesignStatus {
  configured: boolean;
  provider: string;
}
export interface DesignInput {
  skills?: { name: string; instructions: string }[];
  history?: { role: "user" | "assistant"; content: string }[];
  request_id: string;
  /** Bỏ trống khi không gắn skill: AI tự suy ra loại học liệu và số lượng từ yêu cầu. */
  output?: OutputKind;
  prompt: string;
  count?: number;
  documents: Pick<SourceDocument, "name" | "text">[];
  current?: TeachingArtifact;
  lesson_id?: string;
  lesson_ids?: string[];
}
/** Sự kiện timeline thô từ backend (HTTP steps hoặc socket ai_studio.thinking). */
export interface ThinkingEvent {
  run_id: string;
  event_id: string;
  sequence: number;
  phase: string;
  event_type: string;
  status: "running" | "completed" | "failed";
  title?: string;
  detail?: string;
  tool?: string;
  input?: Record<string, unknown>;
  output?: string;
  delta?: string;
  latency_ms?: number;
  data?: unknown;
  timestamp: string;
}
export interface TeachingOutline {
  id: string;
  title: string;
  status: string;
  sections:
    | {
        id: string;
        title: string;
        lessons: { id: string; title: string; content_types: string[] | null }[] | null;
      }[]
    | null;
}
export interface SaveResult {
  kind: OutputKind;
  lesson_id: string;
  lesson_title: string;
  course_id: string;
  course_title: string;
  content_id: string;
  quiz_id?: string;
}
export const openDesignService = {
  status: (signal?: AbortSignal) =>
    api.get<{ data: DesignStatus }>("/open-design/status", { signal }).then((r) => r.data.data),
  document: async (file: File, signal: AbortSignal) => {
    const form = new FormData();
    form.append("file", file);
    const response = await api.post<{ data: { name: string; text: string } }>(
      "/open-design/documents",
      form,
      { signal, timeout: 30000, headers: { "Content-Type": "multipart/form-data" } }
    );
    return response.data.data;
  },
  generate: async (input: DesignInput, signal: AbortSignal) => {
    try {
      const response = await api.post<{
        data: {
          message: string;
          artifact: unknown;
          thinking?: string;
          /** Chưa kiểm: finalizeThinking kiểm từng phần tử và bỏ phần tử sai. */
          steps?: unknown;
          save_target?: unknown;
          duration_ms?: number;
        };
      }>("/open-design/generate", input, { signal, timeout: 260000 });
      const data = response.data.data;
      const target = saveTargetSchema.safeParse(data.save_target);
      let parsedArtifact: TeachingArtifact | null = null;
      if (data.artifact != null) {
        const artifact = artifactSchema.safeParse(data.artifact);
        if (!artifact.success) throw new Error(INVALID_ARTIFACT_COPY);
        parsedArtifact = artifact.data;
      } else if (typeof data.message !== "string" || !data.message.trim()) {
        throw new Error(INVALID_ARTIFACT_COPY);
      }
      return {
        message: data.message,
        artifact: parsedArtifact,
        thinking: data.thinking ?? "",
        steps: Array.isArray(data.steps) ? (data.steps as unknown[]) : [],
        saveTarget: target.success ? (target.data as SaveTarget) : undefined,
        durationMs: data.duration_ms ?? 0,
      };
    } catch (error) {
      if (error instanceof ApiError && error.status >= 500) {
        throw new Error(aiGenerateServerErrorMessage(error.status));
      }
      throw error;
    }
  },
  context: (signal?: AbortSignal) =>
    api
      .get<{ data: TeachingOutline[] }>("/open-design/context", { signal })
      .then((r) => r.data.data ?? []),
  save: (lessonID: string, artifact: TeachingArtifact) =>
    api
      .post<{
        data: SaveResult;
      }>("/open-design/save", { lesson_id: lessonID, artifact }, { timeout: 30000 })
      .then((r) => r.data.data),
  cancel: (requestID: string) =>
    api
      .post<{ data: { cancelled: boolean } }>("/open-design/cancel", { request_id: requestID })
      .then((r) => r.data.data),
};
