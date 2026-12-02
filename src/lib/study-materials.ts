import { lessonAttachmentService } from "@/services/lesson-attachment.service";
import {
  studyAssistService,
  type StudyScope,
  type StudySegment,
} from "@/services/study-assist.service";

/** Lightweight lexical retrieval; source files stay in the existing lesson attachment system. */
export function relevantStudyMaterials(
  text: string,
  segments: StudySegment[],
  limit = 11000
): string {
  const words = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[a-z0-9đ]{3,}/g) ?? [];
  const terms = new Set(words(segments.map((s) => s.text).join(" ")));
  const chunks = text.match(/[\s\S]{1,1200}/g) ?? [];
  let remaining = limit;
  return chunks
    .map((chunk, index) => ({
      chunk,
      index,
      score: words(chunk).reduce((sum, w) => sum + (terms.has(w) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 8)
    .map((item) => {
      const chunk = item.chunk.slice(0, Math.max(0, remaining - 2));
      remaining -= chunk.length + 2;
      return { ...item, chunk };
    })
    .filter((item) => item.chunk.length > 0)
    .sort((a, b) => a.index - b.index)
    .map((c) => c.chunk)
    .join("\n\n")
    .slice(0, limit);
}

export async function loadStudyMaterials(
  scope: StudyScope,
  seed: string,
  lessonId?: string | null
): Promise<{ text: string; missing: number }> {
  const targetLessonId = scope.lesson_id ?? lessonId ?? "";
  if (!targetLessonId) return { text: seed, missing: 0 };
  const items = await lessonAttachmentService.list(targetLessonId);
  const supported = items
    .filter((f) => /\.(pdf|docx|pptx|txt|md)$/i.test(f.file_name) && f.file_size <= 3 * 1024 * 1024)
    .slice(0, 3);
  const extracted = await Promise.allSettled(
    supported.map(async (item) => {
      const response = await fetch(item.url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error("download");
      const blob = await response.blob();
      if (blob.size > 3 * 1024 * 1024) throw new Error("size");
      const doc = await studyAssistService.document(
        scope,
        new File([blob], item.file_name, { type: item.mime_type })
      );
      return `${doc.name}:\n${doc.text}`;
    })
  );
  return {
    text: [seed, ...extracted.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))].join(
      "\n\n"
    ),
    missing: items.length - extracted.filter((r) => r.status === "fulfilled").length,
  };
}
