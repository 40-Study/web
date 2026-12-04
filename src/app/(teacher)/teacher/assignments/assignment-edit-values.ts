/**
 * Giá trị + luật kiểm của form "Sửa đề" (chế độ sửa của `AssignmentCreateFormCard`), tách riêng để test không cần dựng form.
 *
 * Quy ước (backend #253, PUT /assignments/:id): chỉ gửi trường ĐÃ ĐỔI (bỏ trống = giữ nguyên); mốc giờ RFC3339 và không xoá được
 * qua PUT; đổi `end_time` sang mốc đã qua → ERR_DUE_DATE_IN_PAST; đổi một trong hai mốc mà mở bài không trước hạn nộp →
 * ERR_INVALID_TIME_RANGE. Ô giờ hiểu theo giờ Việt Nam như các màn quản lý bài khác (gia hạn, nhân bản).
 */
import type { AssignmentEditPayload } from "@/services/assignment-manage.service";
import type { AssignmentResponseDTO, DifficultyLevel } from "@/services/assignment.service";
import { errorCode, fromDateTimeLocalValue, toDateTimeLocalValue } from "@/components/teacher-assignments/assignment-manage-format";
import { getErrorMessage } from "@/lib/error-messages";

export interface AssignmentEditDraft {
  title: string;
  description: string;
  difficulty: DifficultyLevel;
  /** Danh sách ngôn ngữ phân cách bởi dấu phẩy, như form tạo. */
  language: string;
  /** "YYYY-MM-DDTHH:mm" giờ Việt Nam; rỗng = chưa đặt. */
  startAt: string;
  dueAt: string;
  starterCode: string;
  timeLimit: string;
  memoryLimit: string;
  allowLate: boolean;
  latePenalty: string;
  maxLateDays: string;
  graceMinutes: string;
}

export type EditField = keyof AssignmentEditDraft;
export type EditFieldErrors = Partial<Record<EditField, string>>;

export const MEMORY_LIMIT_MIN_MB = 64;
/** Máy chấm chỉ tôn trọng 1..20 giây mỗi test. */
export const TIME_LIMIT_MAX_SECONDS = 20;
/** Ngôn ngữ không có máy chấm: bài code không dùng được. */
export const NON_JUDGE_LANGUAGES = ["json", "text"];
export const MEMORY_LIMIT_MAX_MB = 1500;

export const TIME_RANGE_MESSAGE = "Giờ mở bài phải trước hạn nộp.";
export const DUE_IN_PAST_MESSAGE = "Hạn nộp phải ở tương lai. Hãy chọn lại hạn nộp.";
export const INVALID_TIME_MESSAGE = "Thời điểm không hợp lệ. Hãy chọn lại ngày giờ.";
export const DESCRIPTION_REQUIRED_MESSAGE = "Yêu cầu chi tiết không được để trống.";

/**
 * HTML của Tiptap mà không có chữ: "<p></p>", "<p> </p>", "<p><br></p>", "&nbsp;"... Ảnh / bảng / video vẫn tính là có nội dung.
 * Dùng cho kiểm tra bắt buộc của "Yêu cầu chi tiết" ở cả form tạo và form sửa.
 */
export function isBlankHtml(html: string | null | undefined): boolean {
  if (!html) return true;
  if (/<(img|video|iframe|table|hr)\b/i.test(html)) return false;
  const text = html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|\u00a0/gi, " ")
    .trim();
  return text === "";
}

/** "python, cpp" → ["python", "cpp"]. */
export function parseLanguages(value: string): string[] {
  return languages(value);
}

export function draftFromAssignment(a: AssignmentResponseDTO): AssignmentEditDraft {
  return {
    title: a.title ?? "",
    description: a.description ?? "",
    difficulty: a.difficulty ?? "medium",
    language: (a.language ?? []).join(", "),
    startAt: toDateTimeLocalValue(a.start_time),
    dueAt: toDateTimeLocalValue(a.end_time),
    starterCode: a.starter_code ?? "",
    timeLimit: a.time_limit ? String(a.time_limit) : "",
    memoryLimit: a.memory_limit ? String(a.memory_limit) : "",
    allowLate: !!a.allow_late_submission,
    latePenalty: String(a.late_penalty_percent ?? 0),
    maxLateDays: String(a.max_late_days ?? 0),
    graceMinutes: String(a.grace_period_minutes ?? 0),
  };
}

function languages(value: string): string[] {
  return value
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Số nguyên trong [min, max]; null khi rỗng / sai. */
function intIn(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return n >= min && n <= max ? n : null;
}

const NUMBER_RULES = {
  timeLimit: {
    min: 1,
    max: TIME_LIMIT_MAX_SECONDS,
    message: `Giới hạn thời gian phải từ 1 đến ${TIME_LIMIT_MAX_SECONDS} giây mỗi test.`,
  },
  memoryLimit: {
    min: MEMORY_LIMIT_MIN_MB,
    max: MEMORY_LIMIT_MAX_MB,
    message: `Giới hạn bộ nhớ phải từ ${MEMORY_LIMIT_MIN_MB} đến ${MEMORY_LIMIT_MAX_MB} MB.`,
  },
  latePenalty: { min: 0, max: 100, message: "Phần trăm trừ điểm nộp muộn phải từ 0 đến 100." },
  maxLateDays: { min: 0, max: 365, message: "Số ngày nộp muộn tối đa phải từ 0 đến 365 (0 = không giới hạn)." },
  graceMinutes: { min: 0, max: 10080, message: "Ân hạn phải từ 0 đến 10080 phút (7 ngày)." },
} as const;

/**
 * Lỗi theo ô. Chỉ xét ô đã đổi (bài cũ đang lệch dữ liệu vẫn sửa được tiêu đề, giống backend). `isCode`: bài code (ngôn ngữ
 * sửa được, bắt buộc, phải là ngôn ngữ có máy chấm); bài khác không sửa ngôn ngữ ở đây.
 */
export function validateEditDraft(
  draft: AssignmentEditDraft,
  initial: AssignmentEditDraft,
  opts: { isCode: boolean; now?: Date }
): EditFieldErrors {
  const now = opts.now ?? new Date();
  const errors: EditFieldErrors = {};
  const changed = (f: EditField) => draft[f] !== initial[f];

  const title = draft.title.trim();
  if (changed("title") && (title.length < 3 || title.length > 255)) errors.title = "Tên bài tập cần từ 3 đến 255 ký tự.";
  if (changed("description") && isBlankHtml(draft.description)) errors.description = DESCRIPTION_REQUIRED_MESSAGE;
  if (opts.isCode && changed("language")) {
    const lang = languages(draft.language);
    const nonJudge = lang.filter((l) => NON_JUDGE_LANGUAGES.includes(l.toLowerCase()));
    if (lang.length === 0) errors.language = "Cần ít nhất một ngôn ngữ.";
    else if (nonJudge.length > 0) {
      errors.language = `Bài code cần ngôn ngữ lập trình có máy chấm; “${nonJudge.join(", ")}” không chấm được.`;
    }
  }

  if (opts.isCode) {
    for (const f of ["timeLimit", "memoryLimit"] as const) {
      if (changed(f) && intIn(draft[f], NUMBER_RULES[f].min, NUMBER_RULES[f].max) === null) errors[f] = NUMBER_RULES[f].message;
    }
  }
  // Trừ điểm / số ngày nộp muộn chỉ có nghĩa khi cho nộp muộn: tắt thì ô bị khoá, không kiểm và không gửi.
  const lateFields = draft.allowLate ? (["latePenalty", "maxLateDays", "graceMinutes"] as const) : (["graceMinutes"] as const);
  for (const f of lateFields) {
    if (changed(f) && intIn(draft[f], NUMBER_RULES[f].min, NUMBER_RULES[f].max) === null) errors[f] = NUMBER_RULES[f].message;
  }

  const startChanged = changed("startAt");
  const dueChanged = changed("dueAt");
  const start = draft.startAt ? fromDateTimeLocalValue(draft.startAt) : null;
  const due = draft.dueAt ? fromDateTimeLocalValue(draft.dueAt) : null;
  if (startChanged) {
    if (!draft.startAt) errors.startAt = "Không xoá được giờ mở bài đã đặt. Hãy chọn mốc khác.";
    else if (!start) errors.startAt = INVALID_TIME_MESSAGE;
  }
  if (dueChanged) {
    if (!draft.dueAt) errors.dueAt = "Không xoá được hạn nộp đã đặt. Hãy chọn mốc khác.";
    else if (!due) errors.dueAt = INVALID_TIME_MESSAGE;
    else if (new Date(due).getTime() <= now.getTime()) errors.dueAt = DUE_IN_PAST_MESSAGE;
  }
  if ((startChanged || dueChanged) && start && due && !errors.startAt && !errors.dueAt && new Date(start) >= new Date(due)) {
    if (dueChanged) errors.dueAt = TIME_RANGE_MESSAGE;
    else errors.startAt = TIME_RANGE_MESSAGE;
  }
  return errors;
}

/**
 * Body PUT chỉ gồm trường đã đổi. Gọi sau khi `validateEditDraft` không còn lỗi. Bài không phải code: không gửi ngôn ngữ, code
 * mẫu, giới hạn chấm (các ô đó không hiện). Tắt "Cho nộp muộn": không gửi trừ điểm / số ngày nộp muộn.
 */
export function buildEditPayload(
  initial: AssignmentEditDraft,
  draft: AssignmentEditDraft,
  opts: { isCode: boolean } = { isCode: true }
): AssignmentEditPayload {
  const p: AssignmentEditPayload = {};
  if (draft.title.trim() !== initial.title.trim()) p.title = draft.title.trim();
  if (draft.description !== initial.description) p.description = draft.description.trim();
  if (draft.difficulty !== initial.difficulty) p.difficulty = draft.difficulty;
  if (opts.isCode) {
    const lang = languages(draft.language);
    if (lang.join(",") !== languages(initial.language).join(",") && lang.length > 0) p.language = lang;
    if (draft.starterCode !== initial.starterCode) p.starter_code = draft.starterCode;
    if (draft.timeLimit !== initial.timeLimit) p.time_limit = Number(draft.timeLimit.trim());
    if (draft.memoryLimit !== initial.memoryLimit) p.memory_limit = Number(draft.memoryLimit.trim());
  }
  if (draft.startAt !== initial.startAt && draft.startAt) p.start_time = fromDateTimeLocalValue(draft.startAt) ?? undefined;
  if (draft.dueAt !== initial.dueAt && draft.dueAt) p.end_time = fromDateTimeLocalValue(draft.dueAt) ?? undefined;
  if (draft.allowLate !== initial.allowLate) p.allow_late_submission = draft.allowLate;
  if (draft.allowLate && draft.latePenalty !== initial.latePenalty) p.late_penalty_percent = Number(draft.latePenalty.trim());
  if (draft.allowLate && draft.maxLateDays !== initial.maxLateDays) p.max_late_days = Number(draft.maxLateDays.trim());
  if (draft.graceMinutes !== initial.graceMinutes) p.grace_period_minutes = Number(draft.graceMinutes.trim());
  return p;
}

/** Trường ảnh hưởng tới cách chấm: đổi khi đã có bài nộp thì nhắc bài nộp cũ không tự chấm lại. */
export const JUDGE_AFFECTING_FIELDS: (keyof AssignmentEditPayload)[] = ["language", "time_limit", "memory_limit"];

export function touchesJudging(payload: AssignmentEditPayload): boolean {
  return JUDGE_AFFECTING_FIELDS.some((f) => payload[f] !== undefined);
}

const API_FIELD: Record<string, EditField> = {
  title: "title",
  description: "description",
  difficulty: "difficulty",
  language: "language",
  starter_code: "starterCode",
  time_limit: "timeLimit",
  memory_limit: "memoryLimit",
  start_time: "startAt",
  end_time: "dueAt",
  allow_late_submission: "allowLate",
  late_penalty_percent: "latePenalty",
  max_late_days: "maxLateDays",
  grace_period_minutes: "graceMinutes",
};

function responseBody(error: unknown): Record<string, unknown> | undefined {
  return (error as { responseBody?: Record<string, unknown> } | null)?.responseBody;
}

/**
 * Lỗi của PUT → lỗi theo ô (ưu tiên) và/hoặc một câu chung. ERR_VALIDATION đọc `errors[{field, message}]` (câu tiếng Việt của
 * backend); ERR_INVALID_TIME đọc `field`; ERR_INVALID_TIME_RANGE gắn vào ô đã đổi; ERR_DUE_DATE_IN_PAST gắn vào hạn nộp.
 */
export function mapEditError(error: unknown, payload: AssignmentEditPayload): { fieldErrors: EditFieldErrors; message?: string } {
  const code = errorCode(error);
  const body = responseBody(error);
  // Thân lỗi nào có `errors: [{field, message}]` (ERR_VALIDATION, lỗi giới hạn bộ nhớ, hoặc mã khác về sau) đều gắn vào ô.
  if (Array.isArray(body?.errors)) {
    const fieldErrors: EditFieldErrors = {};
    for (const e of body.errors as { field?: string; message?: string }[]) {
      const field = e?.field ? API_FIELD[e.field] : undefined;
      if (field && !fieldErrors[field]) fieldErrors[field] = e.message || "Giá trị không hợp lệ.";
    }
    if (Object.keys(fieldErrors).length > 0) return { fieldErrors };
  }
  switch (code) {
    case "ERR_VALIDATION":
      return { fieldErrors: {}, message: getErrorMessage(error, "Dữ liệu chưa hợp lệ. Hãy kiểm tra lại các ô.") };
    case "ERR_INVALID_TIME": {
      const field = body?.field === "start_time" ? "startAt" : "dueAt";
      return { fieldErrors: { [field]: INVALID_TIME_MESSAGE } };
    }
    case "ERR_INVALID_TIME_RANGE":
      return { fieldErrors: { [payload.end_time !== undefined ? "dueAt" : "startAt"]: TIME_RANGE_MESSAGE } };
    case "ERR_DUE_DATE_IN_PAST":
      return { fieldErrors: { dueAt: DUE_IN_PAST_MESSAGE } };
    case "ASSIGNMENT_NO_TEST_CASES":
      return {
        fieldErrors: {
          language: "Bài đang công bố chưa có test case nên chưa đổi sang ngôn ngữ lập trình được. Hãy thêm test case trước.",
        },
      };
    case "ERR_FORBIDDEN":
      return { fieldErrors: {}, message: "Bạn chỉ xem được bài này, không sửa được đề." };
    case "ERR_NOT_FOUND":
      return { fieldErrors: {}, message: "Không tìm thấy bài tập hoặc bạn không còn quyền sửa bài này." };
    default:
      return { fieldErrors: {}, message: getErrorMessage(error, "Không lưu được thay đổi") };
  }
}
