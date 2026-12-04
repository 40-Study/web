"use client";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EXERCISE_LANGUAGES, type TeachingArtifact } from "@/lib/open-design/project";
import { Label } from "@/components/ui/label";

type LessonPart = Extract<TeachingArtifact, { kind: "outline" | "reading" | "exercise" }>;
const KIND_NAME = { outline: "dàn ý", reading: "bài đọc", exercise: "bài tập" } as const;

/** Mỗi dòng của ô nhập là một phần tử; dòng trống bị bỏ khi lưu vào bản nháp. */
const toLines = (value: string) => value.split("\n");
const fromLines = (items: string[]) => items.join("\n");

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Label className="block space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </Label>
  );
}

/** Sửa tay dàn ý, bài đọc và bài tập lập trình. Mọi thay đổi chỉ nằm trong bản nháp cho tới khi giáo viên lưu. */
export function LessonPartEditor({
  artifact,
  onChange,
  disabled = false,
}: {
  artifact: LessonPart;
  onChange: (artifact: TeachingArtifact) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-5 p-4 sm:p-6">
      <Field label={`Tên ${KIND_NAME[artifact.kind]}`}>
        <Input
          maxLength={160}
          value={artifact.title}
          onChange={(e) => onChange({ ...artifact, title: e.target.value })}
        />
      </Field>
      {artifact.kind === "outline" && <OutlineFields artifact={artifact} onChange={onChange} />}
      {artifact.kind === "reading" && <ReadingFields artifact={artifact} onChange={onChange} />}
      {artifact.kind === "exercise" && <ExerciseFields artifact={artifact} onChange={onChange} />}
    </fieldset>
  );
}

type Props<K extends LessonPart["kind"]> = {
  artifact: Extract<LessonPart, { kind: K }>;
  onChange: (artifact: TeachingArtifact) => void;
};

function OutlineFields({ artifact, onChange }: Props<"outline">) {
  const outline = artifact.outline;
  const set = (patch: Partial<typeof outline>) =>
    onChange({ ...artifact, outline: { ...outline, ...patch } });
  const setSection = (index: number, patch: Partial<(typeof outline.sections)[number]>) =>
    set({ sections: outline.sections.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  return (
    <>
      <Field label="Mục tiêu bài học (mỗi dòng một mục tiêu)">
        <Textarea
          rows={4}
          className="min-h-0 resize-y"
          value={fromLines(outline.objectives)}
          onChange={(e) => set({ objectives: toLines(e.target.value) })}
        />
      </Field>
      {outline.sections.map((section, i) => (
        <div key={i} className="space-y-3 rounded-card border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Phần {i + 1}</h3>
            <Button
              type="button"
              variant="destructiveGhost"
              size="sm"
              disabled={outline.sections.length === 1}
              onClick={() => set({ sections: outline.sections.filter((_, j) => j !== i) })}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Xoá phần
            </Button>
          </div>
          <Field label="Tên phần">
            <Input
              maxLength={160}
              value={section.title}
              onChange={(e) => setSection(i, { title: e.target.value })}
            />
          </Field>
          <Field label="Thời lượng (phút)">
            <Input
              type="number"
              min={0}
              max={300}
              value={section.minutes}
              onChange={(e) => setSection(i, { minutes: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label="Ý chính (mỗi dòng một ý)">
            <Textarea
              rows={3}
              className="min-h-0 resize-y"
              value={fromLines(section.points)}
              onChange={(e) => setSection(i, { points: toLines(e.target.value) })}
            />
          </Field>
          <Field label="Hoạt động trên lớp">
            <Input
              maxLength={400}
              value={section.activity}
              onChange={(e) => setSection(i, { activity: e.target.value })}
            />
          </Field>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={outline.sections.length >= 12}
        onClick={() =>
          set({
            sections: [
              ...outline.sections,
              { title: "Phần mới", minutes: 10, points: ["Ý chính"], activity: "" },
            ],
          })
        }
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" /> Thêm phần
      </Button>
    </>
  );
}

function ReadingFields({ artifact, onChange }: Props<"reading">) {
  const reading = artifact.reading;
  const set = (patch: Partial<typeof reading>) =>
    onChange({ ...artifact, reading: { ...reading, ...patch } });
  const setSection = (index: number, patch: Partial<(typeof reading.sections)[number]>) =>
    set({ sections: reading.sections.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  return (
    <>
      {reading.sections.map((section, i) => (
        <div key={i} className="space-y-3 rounded-card border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Mục {i + 1}</h3>
            <Button
              type="button"
              variant="destructiveGhost"
              size="sm"
              disabled={reading.sections.length === 1}
              onClick={() => set({ sections: reading.sections.filter((_, j) => j !== i) })}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Xoá mục
            </Button>
          </div>
          <Field label="Tiêu đề mục">
            <Input
              maxLength={160}
              value={section.heading}
              onChange={(e) => setSection(i, { heading: e.target.value })}
            />
          </Field>
          <Field label="Đoạn văn (cách nhau bằng một dòng trống)">
            <Textarea
              rows={6}
              className="min-h-0 resize-y"
              value={section.paragraphs.join("\n\n")}
              onChange={(e) => setSection(i, { paragraphs: e.target.value.split(/\n{2,}/) })}
            />
          </Field>
          <Field label="Gạch đầu dòng (mỗi dòng một ý)">
            <Textarea
              rows={3}
              className="min-h-0 resize-y"
              value={fromLines(section.bullets)}
              onChange={(e) =>
                setSection(i, { bullets: e.target.value ? toLines(e.target.value) : [] })
              }
            />
          </Field>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={reading.sections.length >= 15}
        onClick={() =>
          set({
            sections: [
              ...reading.sections,
              { heading: "Mục mới", paragraphs: ["Nội dung"], bullets: [], code: null },
            ],
          })
        }
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" /> Thêm mục
      </Button>
      <Field label="Ý cần nhớ (mỗi dòng một ý)">
        <Textarea
          rows={3}
          className="min-h-0 resize-y"
          value={fromLines(reading.key_takeaways)}
          onChange={(e) => set({ key_takeaways: e.target.value ? toLines(e.target.value) : [] })}
        />
      </Field>
    </>
  );
}

function ExerciseFields({ artifact, onChange }: Props<"exercise">) {
  const exercise = artifact.exercise;
  const set = (patch: Partial<typeof exercise>) =>
    onChange({ ...artifact, exercise: { ...exercise, ...patch } });
  const setTest = (index: number, patch: Partial<(typeof exercise.test_cases)[number]>) =>
    set({ test_cases: exercise.test_cases.map((t, i) => (i === index ? { ...t, ...patch } : t)) });
  return (
    <>
      <Field label="Đề bài">
        <Textarea
          rows={8}
          maxLength={6000}
          className="min-h-0 resize-y"
          value={exercise.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Độ khó">
          <Select
            value={exercise.difficulty}
            onValueChange={(value) => set({ difficulty: value as typeof exercise.difficulty })}
          >
            <SelectTrigger aria-label="Độ khó">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="easy">Dễ</SelectItem>
              <SelectItem value="medium">Trung bình</SelectItem>
              <SelectItem value="hard">Khó</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Ngôn ngữ chính">
          <Select
            value={exercise.languages[0]}
            onValueChange={(value) => {
              const first = value as (typeof EXERCISE_LANGUAGES)[number];
              set({ languages: [first, ...exercise.languages.filter((l) => l !== first)] });
            }}
          >
            <SelectTrigger aria-label="Ngôn ngữ chính">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXERCISE_LANGUAGES.map((language) => (
                <SelectItem key={language} value={language}>
                  {language}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field label="Mã khởi đầu">
        <Textarea
          rows={5}
          maxLength={4000}
          className="min-h-0 resize-y font-mono"
          value={exercise.starter_code}
          onChange={(e) => set({ starter_code: e.target.value })}
        />
      </Field>
      {exercise.test_cases.map((test, i) => (
        <div key={i} className="space-y-3 rounded-card border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">Test {i + 1}</h3>
            <Button
              type="button"
              variant="destructiveGhost"
              size="sm"
              disabled={exercise.test_cases.length === 1}
              onClick={() => set({ test_cases: exercise.test_cases.filter((_, j) => j !== i) })}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Xoá test
            </Button>
          </div>
          <Field label={`Đầu vào test ${i + 1}`}>
            <Textarea
              rows={2}
              className="min-h-0 resize-y font-mono"
              value={test.input}
              onChange={(e) => setTest(i, { input: e.target.value })}
            />
          </Field>
          <Field label={`Kết quả mong đợi test ${i + 1}`}>
            <Textarea
              rows={2}
              className="min-h-0 resize-y font-mono"
              value={test.expected_output}
              onChange={(e) => setTest(i, { expected_output: e.target.value })}
            />
          </Field>
          <Label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={test.is_hidden}
              onCheckedChange={(checked) => setTest(i, { is_hidden: checked === true })}
            />
            Test ẩn (học viên không thấy)
          </Label>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={exercise.test_cases.length >= 20}
        onClick={() =>
          set({
            test_cases: [
              ...exercise.test_cases,
              { input: "", expected_output: "", is_hidden: true },
            ],
          })
        }
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" /> Thêm test
      </Button>
    </>
  );
}
