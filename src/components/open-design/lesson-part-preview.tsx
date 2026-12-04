"use client";
import { Clock, EyeOff, Target } from "lucide-react";
import { AiMarkdown } from "@/components/ai/ai-markdown";
import {
  LevelBadge,
  MetaChip,
  NumberBadge,
  PREVIEW_CARD,
  PreviewHero,
} from "./preview-primitives";
import type {
  TeachingArtifact,
  TeachingExercise,
  TeachingOutline,
  TeachingReading,
} from "@/lib/open-design/project";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const CODE_BLOCK = "overflow-x-auto rounded-xl border bg-muted p-3 font-mono text-xs leading-relaxed";

type LessonPart = Extract<TeachingArtifact, { kind: "outline" | "reading" | "exercise" }>;

/** Xem trước dàn ý, bài đọc và bài tập lập trình đúng như nội dung sẽ lưu vào bài giảng. */
export function LessonPartPreview({ artifact }: { artifact: LessonPart }) {
  return (
    <article className="teaching-tools mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
      <PreviewHero
        eyebrow={
          artifact.kind === "outline"
            ? "Dàn ý bài học"
            : artifact.kind === "reading"
              ? "Bài đọc"
              : "Bài tập lập trình"
        }
        title={artifact.title}
      />
      {artifact.kind === "outline" && <OutlineBody outline={artifact.outline} />}
      {artifact.kind === "reading" && <ReadingBody reading={artifact.reading} />}
      {artifact.kind === "exercise" && <ExerciseBody exercise={artifact.exercise} />}
    </article>
  );
}

function OutlineBody({ outline }: { outline: TeachingOutline }) {
  const total = outline.sections.reduce((sum, section) => sum + (section.minutes ?? 0), 0);
  return (
    <>
      {outline.summary && <p className="text-sm text-muted-foreground">{outline.summary}</p>}
      <section className={PREVIEW_CARD} aria-label="Mục tiêu bài học">
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Target className="h-4 w-4" /> Mục tiêu bài học
        </h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {outline.objectives.map((objective, i) => (
            <li key={i}>{objective}</li>
          ))}
        </ul>
      </section>
      <ol className="space-y-3" aria-label="Các phần của buổi học">
        {outline.sections.map((section, i) => (
          <li key={i} className={PREVIEW_CARD}>
            <div className="mb-3 flex items-center gap-2.5">
              <NumberBadge n={i + 1} />
              <h3 className="min-w-0 flex-1 font-semibold">{section.title}</h3>
              {!!section.minutes && (
                <MetaChip>
                  <Clock className="h-3 w-3" /> {section.minutes} phút
                </MetaChip>
              )}
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {section.points.map((point, j) => (
                <li key={j}>{point}</li>
              ))}
            </ul>
            {section.activity && (
              <p className="mt-2 text-sm">
                <strong>Hoạt động:</strong> {section.activity}
              </p>
            )}
          </li>
        ))}
      </ol>
      {total > 0 && <p className="text-xs text-muted-foreground">Tổng thời lượng: {total} phút</p>}
    </>
  );
}

function ReadingBody({ reading }: { reading: TeachingReading }) {
  return (
    <>
      {reading.summary && <p className="text-sm italic text-muted-foreground">{reading.summary}</p>}
      {reading.sections.map((section, i) => (
        <section key={i} className="space-y-2">
          <h3 className="text-base font-semibold">{section.heading}</h3>
          {section.paragraphs.map((paragraph, j) => (
            <p key={j} className="whitespace-pre-line text-sm leading-relaxed">
              {paragraph}
            </p>
          ))}
          {section.bullets.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {section.bullets.map((bullet, j) => (
                <li key={j}>{bullet}</li>
              ))}
            </ul>
          )}
          {section.code && (
            <figure>
              {section.code.caption && (
                <figcaption className="mb-1 text-xs font-semibold">
                  {section.code.caption}
                </figcaption>
              )}
              <pre className={CODE_BLOCK}>
                <code>{section.code.content}</code>
              </pre>
            </figure>
          )}
        </section>
      ))}
      {reading.key_takeaways.length > 0 && (
        <section className={PREVIEW_CARD} aria-label="Ghi nhớ">
          <h3 className="mb-2 text-sm font-semibold">Ghi nhớ</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {reading.key_takeaways.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function ExerciseBody({ exercise }: { exercise: TeachingExercise }) {
  const hidden = exercise.test_cases.filter((test) => test.is_hidden).length;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <LevelBadge level={exercise.difficulty} />
        {exercise.languages.map((language) => (
          <MetaChip key={language}>{language}</MetaChip>
        ))}
        <span>
          {exercise.test_cases.length} test · {hidden} ẩn
        </span>
      </div>
      <section className={PREVIEW_CARD} aria-label="Đề bài">
        <h3 className="mb-2 text-sm font-semibold">Đề bài</h3>
        {/* Đề bài do AI soạn dùng Markdown (in đậm, `mã`, danh sách); hiện như học viên sẽ đọc. */}
        <AiMarkdown text={exercise.description} className="space-y-2 break-words text-sm leading-relaxed" />
      </section>
      {exercise.starter_code && (
        <section aria-label="Mã khởi đầu">
          <h3 className="mb-1 text-sm font-semibold">Mã khởi đầu</h3>
          <pre className={CODE_BLOCK}>
            <code>{exercise.starter_code}</code>
          </pre>
        </section>
      )}
      <section aria-label="Test chấm">
        <h3 className="mb-2 text-sm font-semibold">Test chấm</h3>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table className="w-full text-left text-sm">
            <TableHeader className="bg-muted text-muted-foreground">
              <TableRow>
                <TableHead className="px-3 py-2">#</TableHead>
                <TableHead className="px-3 py-2">Đầu vào</TableHead>
                <TableHead className="px-3 py-2">Kết quả mong đợi</TableHead>
                <TableHead className="px-3 py-2">Loại</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exercise.test_cases.map((test, i) => (
                <TableRow key={i} className="border-t align-top">
                  <TableCell className="px-3 py-2">{i + 1}</TableCell>
                  <TableCell className="px-3 py-2">
                    <pre className="whitespace-pre-wrap">{test.input}</pre>
                  </TableCell>
                  <TableCell className="px-3 py-2">
                    <pre className="whitespace-pre-wrap">{test.expected_output}</pre>
                  </TableCell>
                  <TableCell className="px-3 py-2">
                    {test.is_hidden ? (
                      <span className="inline-flex items-center gap-1">
                        <EyeOff className="h-3 w-3" /> Ẩn
                      </span>
                    ) : (
                      "Mẫu"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Học viên chỉ thấy test mẫu. Hãy chạy thử lời giải của bạn với các test này trước khi lưu.
        </p>
      </section>
    </>
  );
}
