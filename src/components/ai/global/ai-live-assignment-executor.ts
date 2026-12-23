import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";
import { assignmentService } from "@/services/assignment.service";
import type { AiChatAction, LiveAssignmentPayload, LiveAssignmentVerification } from "@/services/ai.service";

export const AI_DRAFT_NOT_FOUND_CODE = "AI_DRAFT_NOT_FOUND";
export const AI_DRAFT_EXPIRED_MESSAGE = "Bản nháp đã hết hạn hoặc đã được giao. Hãy nhờ AI soạn lại.";

const KIND_LABELS: Record<string, string> = {
  code: "Code",
  multiple_choice: "Trắc nghiệm",
  essay: "Tự luận",
};

export interface LiveAssignmentVerificationNote {
  tone: "ok" | "warn";
  text: string;
}

export interface LiveAssignmentSummary {
  title: string;
  lines: string[];
  verification?: LiveAssignmentVerificationNote;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function verificationNote(status: LiveAssignmentVerification | undefined, total: number): LiveAssignmentVerificationNote | undefined {
  switch (status) {
    case "passed":
      return { tone: "ok", text: `Đã chạy thử lời giải mẫu: ${total}/${total} test đúng` };
    case "skipped":
      return { tone: "warn", text: "Chưa chạy thử test" };
    case "judge_unavailable":
      return { tone: "warn", text: "Máy chấm bận, chưa kiểm được test" };
    default:
      return undefined;
  }
}

/** Dòng tóm tắt bản nháp để giáo viên đọc trước khi bấm "Giao ngay". Chỉ đọc payload, không gọi API. */
export function describeLiveAssignment(action: AiChatAction): LiveAssignmentSummary {
  const p = (action.payload ?? {}) as LiveAssignmentPayload;
  const kind = text(p.kind);
  const total = num(p.tests_total);
  const hidden = num(p.tests_hidden);
  const questions = num(p.questions);
  const minutes = num(p.duration_minutes);
  const languages = text(p.languages);
  const lines = [
    ...(KIND_LABELS[kind] ? [`Loại: ${KIND_LABELS[kind]}`] : []),
    ...(kind === "code" && languages ? [`Ngôn ngữ: ${languages}`] : []),
    ...(kind === "code" && total ? [`${total} test${hidden ? ` (${hidden} ẩn)` : ""}`] : []),
    ...(kind === "multiple_choice" && questions ? [`${questions} câu`] : []),
    ...(minutes ? [`Hạn: ${minutes} phút`] : []),
  ];
  return {
    title: text(p.title) || action.label || "Giao bài tập",
    lines,
    // Chỉ bài code mới có test để chạy thử.
    verification: kind === "code" ? verificationNote(p.verification, total) : undefined,
  };
}

/** Giao bản nháp (mã nằm ở `target_id`). Bản nháp hết hạn / đã giao → 404, đổi sang câu hướng dẫn cho giáo viên. */
export const publishLiveAssignmentDraft = (action: AiChatAction) => assignmentService.publishAiDraft(action.target_id);

export function liveAssignmentErrorMessage(error: unknown): string {
  if (error instanceof ApiError && (error.code === AI_DRAFT_NOT_FOUND_CODE || error.status === 404)) {
    return AI_DRAFT_EXPIRED_MESSAGE;
  }
  return getErrorMessage(error);
}
