import { z } from "zod";
const text = (max: number) => z.string().trim().min(1).max(max);
export const slideItemSchema = z.object({
  title: z.string().max(120).optional().default(""),
  text: z.string().max(320).optional().default(""),
  label: z.string().max(60).optional().default(""),
  value: z.string().max(40).optional().default(""),
  note: z.string().max(160).optional().default(""),
});
export const slideCodeSchema = z.object({
  language: z.string().max(32).optional().default(""),
  content: text(2400),
  caption: z.string().max(160).optional().default(""),
});
export const slideSchema = z.object({
  title: text(140),
  subtitle: z.string().max(320),
  bullets: z.array(text(240)).max(6),
  notes: z.string().max(3000),
  layout: z.enum([
    "cover",
    "section",
    "content",
    "split",
    "cards",
    "kpi",
    "statement",
    "visual",
    "summary",
  ]),
  highlight: z.string().max(300).optional(),
  items: z.array(slideItemSchema).max(6).optional(),
  code: slideCodeSchema.nullable().optional(),
  visual_html: z.string().max(16000).optional(),
});
export const questionSchema = z
  .object({
    question: text(1000),
    options: z.array(text(500)).length(4),
    correct_answer: z.number().int().min(0).max(3),
    explanation: text(1600),
    difficulty: z.enum(["easy", "medium", "hard"]).optional(),
    topic: z.string().max(80).optional(),
  })
  .refine(
    (q) => new Set(q.options.map((v) => v.trim().toLocaleLowerCase())).size === 4,
    "Các lựa chọn phải khác nhau."
  );
export const artifactSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("slides"),
    title: text(160),
    slides: z.array(slideSchema).min(1).max(20),
  }),
  z.object({
    kind: z.literal("quiz"),
    title: text(160),
    questions: z.array(questionSchema).min(1).max(30),
  }),
]);
export type TeachingArtifact = z.infer<typeof artifactSchema>;
export type TeachingSlide = z.infer<typeof slideSchema>;
export type TeachingSlideItem = z.infer<typeof slideItemSchema>;
export type TeachingSlideCode = z.infer<typeof slideCodeSchema>;
export type TeachingQuestion = z.infer<typeof questionSchema>;
export type OutputKind = TeachingArtifact["kind"];
export type SlideTheme = "blue" | "ink" | "forest" | "ocean" | "sunset";
/** Một bước trong timeline "thinking" của agent (sự kiện ai_studio.thinking từ backend). */
export const thinkingStepSchema = z.object({
  event_id: z.string(),
  phase: z.string(),
  event_type: z.string(),
  status: z.enum(["running", "completed", "failed"]),
  title: z.string().max(300).optional(),
  detail: z.string().max(800).optional(),
  tool: z.string().max(60).optional(),
  output: z.string().max(800).optional(),
  latency_ms: z.number().optional(),
  text: z.string().max(24000).optional(),
});
export type ThinkingStep = z.infer<typeof thinkingStepSchema>;
export const saveTargetSchema = z.object({
  lesson_id: z.string(),
  lesson_title: z.string(),
  section_title: z.string().optional().default(""),
  course_id: z.string(),
  course_title: z.string(),
  reason: z.string().optional().default(""),
});
export type SaveTarget = z.infer<typeof saveTargetSchema>;
export const savedRecordSchema = z.object({
  lesson_id: z.string(),
  lesson_title: z.string(),
  course_id: z.string(),
  course_title: z.string(),
  kind: z.enum(["slides", "quiz"]),
  saved_at: z.string(),
});
export type SavedRecord = z.infer<typeof savedRecordSchema>;
export interface SourceDocument {
  id: string;
  name: string;
  text: string;
}
const versionSchema = z.object({
  id: z.string(),
  artifact: artifactSchema,
  prompt: z.string().max(6000),
  createdAt: z.string(),
});
/** Giới hạn ký tự của một tin nhắn lưu trong projectSchema; câu trả lời dài hơn phải được cắt trước khi lưu. */
export const MESSAGE_TEXT_MAX = 12000;
/** Câu báo khi kết quả AI không khớp schema học liệu; thay cho thông báo Zod tiếng Anh. */
export const INVALID_ARTIFACT_COPY = "Kết quả AI không đúng định dạng học liệu. Hãy thử tạo lại.";
export const MAX_CONTEXT_LESSONS = 10;
const contextLessonSchema = z.object({
  id: z.string(),
  title: z.string(),
  course_title: z.string(),
});
export const projectSchema = z.object({
  skillID: z.string().optional(),
  documents: z
    .array(z.object({ id: z.string(), name: z.string().max(200), text: z.string().max(60000) }))
    .max(3)
    .default([]),
  messages: z
    .array(
      z.object({
        id: z.string(),
        role: z.enum(["user", "assistant"]),
        text: z.string().max(MESSAGE_TEXT_MAX),
        files: z.array(z.string()).max(3).default([]),
        skills: z.array(z.string()).max(3).default([]),
        steps: z.array(thinkingStepSchema).max(60).optional(),
        durationMs: z.number().optional(),
        saveTarget: saveTargetSchema.optional(),
        saved: savedRecordSchema.optional(),
        hasArtifact: z.boolean().optional(),
      })
    )
    .max(80)
    .default([]),
  id: z.string(),
  title: text(160),
  kind: z.enum(["slides", "quiz"]),
  versions: z.array(versionSchema).max(10),
  activeVersion: z.string().nullable(),
  theme: z.enum(["blue", "ink", "forest", "ocean", "sunset"]),
  lessons: z.array(contextLessonSchema).max(MAX_CONTEXT_LESSONS).optional(),
  /** Bài giảng giáo viên chọn làm bối cảnh cho AI (đọc nội dung + nơi lưu mặc định). */
  lesson: z
    .object({ id: z.string(), title: z.string(), course_title: z.string() })
    .nullable()
    .optional(),
});
export type DesignProject = z.infer<typeof projectSchema>;
export function contextLessons(project: DesignProject | null | undefined) {
  return project?.lessons ?? (project?.lesson ? [project.lesson] : []);
}
const projectsSchema = z.array(projectSchema).max(8);
export const projectStorageKey = (userID: string) => `fortex:teacher-tools:v2:${userID}`;
export const selectedProjectStorageKey = (userID: string) =>
  `${projectStorageKey(userID)}:selected`;
export function loadProjects(userID: string): DesignProject[] {
  const stored = localStorage.getItem(projectStorageKey(userID));
  return stored ? projectsSchema.parse(JSON.parse(stored)) : [];
}
/** Khoá riêng giữ bản gốc không đọc được; lần ghi đầu sau khi đọc lỗi không được xoá nó. */
export const projectBackupStorageKey = (userID: string) =>
  `${projectStorageKey(userID)}:unreadable-backup`;
/**
 * Sao chép nguyên văn dữ liệu đang lưu sang khoá backup trước khi bất kỳ lần ghi nào ghi đè khoá chính.
 * Backup đã có đúng giá trị này thì giữ nguyên. Nếu đã có backup khác (lỗi trước đó), giá trị mới được ghi vào
 * khoá riêng để không xoá bản gốc cũ. Trả true chỉ khi giá trị hiện tại đã nằm trong storage sau lệnh này.
 */
export function backupUnreadableProjects(userID: string): boolean {
  try {
    const raw = localStorage.getItem(projectStorageKey(userID));
    if (raw === null) return false;
    const keys = unreadableBackupKeys(userID);
    // Quét mọi khoá backup: tải lại trang nhiều lần với cùng một giá trị không được tạo thêm khoá.
    if (keys.some((key) => localStorage.getItem(key) === raw)) return true;
    const base = projectBackupStorageKey(userID);
    const key = keys.includes(base) ? `${base}:${crypto.randomUUID()}` : base;
    localStorage.setItem(key, raw);
    return localStorage.getItem(key) === raw;
  } catch {
    return false;
  }
}
/** Mọi khoá backup của người dùng: khoá gốc và các khoá `…:unreadable-backup:<id>`. Storage bị chặn thì trả []. */
export function unreadableBackupKeys(userID: string): string[] {
  try {
    const base = projectBackupStorageKey(userID);
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && (key === base || key.startsWith(`${base}:`))) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
}
/**
 * Nguyên văn các bản lưu không đọc được, kèm tên khoá, để tải về. Giữ nguyên chuỗi gốc (không parse lại) vì chính
 * dữ liệu hỏng là thứ cần khôi phục. `includeMain` thêm khoá chính khi đang không đọc được.
 */
export function readUnreadableBackups(
  userID: string,
  includeMain = false
): { key: string; raw: string }[] {
  const keys = unreadableBackupKeys(userID);
  if (includeMain) keys.unshift(projectStorageKey(userID));
  const entries: { key: string; raw: string }[] = [];
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) entries.push({ key, raw });
    } catch {
      /* storage bị chặn: bỏ qua khoá này */
    }
  }
  return entries;
}
/** Xoá mọi bản backup của người dùng. Khoá chính và dữ liệu của người khác không đổi. Storage bị chặn thì không làm gì. */
export function clearUnreadableBackups(userID: string): void {
  try {
    for (const key of unreadableBackupKeys(userID)) localStorage.removeItem(key);
  } catch {
    /* storage bị chặn */
  }
}
/**
 * Ghép lời nhắn AI với dòng tóm tắt cuối (không cắt dòng tóm tắt). Phần lời nhắn bị cắt khi cần, có dấu "…",
 * và không cắt giữa một cặp surrogate (emoji).
 */
export function fitReply(message: string, summary: string): string {
  const separator = "\n\n";
  const room = MESSAGE_TEXT_MAX - separator.length - summary.length;
  if (message.length <= room) return `${message}${separator}${summary}`;
  let cut = Math.max(0, room - 1);
  const code = message.charCodeAt(cut - 1);
  if (cut > 0 && code >= 0xd800 && code <= 0xdbff) cut -= 1;
  return `${message.slice(0, cut)}…${separator}${summary}`;
}
export function saveProjects(userID: string, projects: DesignProject[]): void {
  localStorage.setItem(projectStorageKey(userID), JSON.stringify(projectsSchema.parse(projects)));
}
export function newProject(kind: OutputKind = "slides"): DesignProject {
  return {
    id: crypto.randomUUID(),
    title: kind === "slides" ? "Bộ slide mới" : "Bài trắc nghiệm mới",
    kind,
    versions: [],
    activeVersion: null,
    theme: "blue",
    messages: [],
    documents: [],
  };
}
export function activeArtifact(project: DesignProject | null): TeachingArtifact | null {
  return project?.versions.find((v) => v.id === project.activeVersion)?.artifact ?? null;
}
export function gradeQuiz(questions: TeachingQuestion[], answers: Record<number, number>) {
  return questions.reduce(
    (score, q, index) => score + (answers[index] === q.correct_answer ? 1 : 0),
    0
  );
}
