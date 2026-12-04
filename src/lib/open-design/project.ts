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
/** Danh sách dòng chữ; dòng trống (đang gõ dở trong ô sửa) được bỏ khi kiểm, không làm hỏng bản nháp. */
const lines = (min: number, max: number, each: number) =>
  z.preprocess(
    (value) =>
      Array.isArray(value)
        ? value.filter((item) => typeof item !== "string" || item.trim() !== "")
        : value,
    z.array(text(each)).min(min).max(max)
  );
export const outlineSchema = z.object({
  summary: z.string().max(600).optional().default(""),
  objectives: lines(1, 8, 300),
  sections: z
    .array(
      z.object({
        title: text(160),
        minutes: z.number().int().min(0).max(300).optional().default(0),
        points: lines(1, 8, 300),
        activity: z.string().max(400).optional().default(""),
      })
    )
    .min(1)
    .max(12),
});
export const readingSchema = z.object({
  summary: z.string().max(600).optional().default(""),
  sections: z
    .array(
      z
        .object({
          heading: text(160),
          paragraphs: lines(0, 8, 2000).optional().default([]),
          bullets: lines(0, 8, 300).optional().default([]),
          code: slideCodeSchema.nullable().optional(),
        })
        .refine(
          (section) => section.paragraphs.length + section.bullets.length > 0 || !!section.code,
          "Mỗi mục cần có nội dung."
        )
    )
    .min(1)
    .max(15),
  key_takeaways: lines(0, 8, 300).optional().default([]),
});
/** Ngôn ngữ máy chấm chạy được (khớp CodeLanguageID ở backend). */
export const EXERCISE_LANGUAGES = [
  "python",
  "javascript",
  "typescript",
  "c",
  "cpp",
  "java",
  "go",
  "rust",
  "ruby",
  "php",
  "kotlin",
  "swift",
  "sql",
] as const;
const testText = z.string().min(1).max(2000);
export const exerciseSchema = z
  .object({
    description: text(6000),
    difficulty: z.enum(["easy", "medium", "hard"]),
    languages: z.array(z.enum(EXERCISE_LANGUAGES)).min(1).max(5),
    starter_code: z.string().max(4000).optional().default(""),
    test_cases: z
      .array(
        z.object({
          input: testText,
          expected_output: testText,
          is_hidden: z.boolean().optional().default(false),
        })
      )
      .min(1)
      .max(20),
  })
  .refine((e) => new Set(e.languages).size === e.languages.length, "Ngôn ngữ bị trùng.")
  .refine((e) => e.test_cases.some((t) => !t.is_hidden), "Cần ít nhất một test mẫu công khai.");
export const OUTPUT_KINDS = ["slides", "quiz", "outline", "reading", "exercise"] as const;
/** Tên hiển thị và nơi lưu của từng loại học liệu. */
export const KIND_META: Record<
  (typeof OUTPUT_KINDS)[number],
  { label: string; newTitle: string; savedAs: string }
> = {
  slides: { label: "Slide bài giảng", newTitle: "Bộ slide mới", savedAs: "bài đọc" },
  quiz: { label: "Trắc nghiệm", newTitle: "Bài trắc nghiệm mới", savedAs: "quiz có đáp án" },
  outline: { label: "Dàn ý", newTitle: "Dàn ý bài học mới", savedAs: "bài đọc (dàn ý)" },
  reading: { label: "Bài đọc", newTitle: "Bài đọc mới", savedAs: "bài đọc" },
  exercise: {
    label: "Bài tập lập trình",
    newTitle: "Bài tập lập trình mới",
    savedAs: "bài tập lập trình có test chấm tự động",
  },
};
export const artifactSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("outline"), title: text(160), outline: outlineSchema }),
  z.object({ kind: z.literal("reading"), title: text(160), reading: readingSchema }),
  z.object({ kind: z.literal("exercise"), title: text(160), exercise: exerciseSchema }),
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
export type TeachingOutline = z.infer<typeof outlineSchema>;
export type TeachingReading = z.infer<typeof readingSchema>;
export type TeachingExercise = z.infer<typeof exerciseSchema>;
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
  kind: z.enum(OUTPUT_KINDS),
  saved_at: z.string(),
  /** Phiên bản của bản nháp đã lưu; bản ghi cũ không có thì coi là phiên bản mới nhất lúc đó. */
  version_id: z.string().optional(),
});
export type SavedRecord = z.infer<typeof savedRecordSchema>;
/**
 * Bản ghi "đã lưu vào bài giảng" của đúng phiên bản đang xem (mới nhất nếu có nhiều lần lưu). Xem phiên bản khác hoặc
 * sửa tiếp thì trả undefined, để giao diện không báo đã lưu cho nội dung chưa từng được lưu.
 */
export function savedRecordForActiveVersion(project: {
  messages: { saved?: SavedRecord }[];
  versions: { id: string }[];
  activeVersion: string | null;
}): SavedRecord | undefined {
  const latestVersionID = project.versions[project.versions.length - 1]?.id;
  for (let i = project.messages.length - 1; i >= 0; i--) {
    const saved = project.messages[i].saved;
    if (saved && (saved.version_id ?? latestVersionID) === project.activeVersion) return saved;
  }
  return undefined;
}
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
  kind: z.enum(OUTPUT_KINDS),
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
 * Lời nhắn của AI để lưu vào tin nhắn: dùng nguyên lời nhắn của AI (không ghép thêm dòng "Đã tạo ..." của web, vì thẻ
 * kết quả đã nói điều đó); chỉ khi AI không nói gì mới dùng `fallback`. Cắt khi vượt giới hạn, có dấu "…", và không cắt
 * giữa một cặp surrogate (emoji).
 */
export function fitReply(message: string, fallback: string): string {
  const text = message.trim();
  if (!text) return fallback;
  if (text.length <= MESSAGE_TEXT_MAX) return text;
  let cut = MESSAGE_TEXT_MAX - 1;
  const code = text.charCodeAt(cut - 1);
  if (cut > 0 && code >= 0xd800 && code <= 0xdbff) cut -= 1;
  return `${text.slice(0, cut)}…`;
}
export function saveProjects(userID: string, projects: DesignProject[]): void {
  localStorage.setItem(projectStorageKey(userID), JSON.stringify(projectsSchema.parse(projects)));
}
export function newProject(kind: OutputKind = "slides"): DesignProject {
  return {
    id: crypto.randomUUID(),
    title: KIND_META[kind].newTitle,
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
/** Một dòng mô tả bản nháp: số slide / câu / mục / test. Dùng trong câu tóm tắt và hộp xác nhận lưu. */
export function artifactSummary(artifact: TeachingArtifact): string {
  switch (artifact.kind) {
    case "slides":
      return `${artifact.slides.length} slide`;
    case "quiz":
      return `${artifact.questions.length} câu hỏi`;
    case "outline":
      return `${artifact.outline.objectives.length} mục tiêu, ${artifact.outline.sections.length} phần`;
    case "reading":
      return `${artifact.reading.sections.length} mục`;
    case "exercise": {
      const hidden = artifact.exercise.test_cases.filter((t) => t.is_hidden).length;
      return `${artifact.exercise.test_cases.length} test (${hidden} ẩn)`;
    }
  }
}
