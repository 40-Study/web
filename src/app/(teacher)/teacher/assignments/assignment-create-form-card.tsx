"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { TiptapEditor } from "@/components/editor";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import type { AssignmentEditPayload } from "@/services/assignment-manage.service";
import type { AssignmentResponseDTO, AssignmentType, DifficultyLevel } from "@/services/assignment.service";
import { fromDateTimeLocalValue } from "@/components/teacher-assignments/assignment-manage-format";
import { DUE_DATE_IN_PAST_MESSAGE, isDueDateInPast } from "./assignment-due-date";
import { NON_CODE_ASSIGNMENT_STARTER_CODE } from "./assignment-edit-kind";
import {
  ASSIGNMENT_TYPE_OPTIONS,
  CLASS_WIDE_TYPE_OPTIONS,
  DIFFICULTY_OPTIONS,
  FORM_TYPE_LABEL,
  TYPE_LABEL,
  backendTypeOf,
  isCodeFormType,
  type AssignmentFormType,
} from "./assignment-type-options";
import {
  TIME_LIMIT_MAX_SECONDS,
  buildEditPayload,
  draftFromAssignment,
  isBlankHtml,
  parseLanguages,
  touchesJudging,
  validateEditDraft,
  type AssignmentEditDraft,
  type EditField,
  type EditFieldErrors,
} from "./assignment-edit-values";

export interface AssignmentFormValues {
  type: AssignmentType;
  title: string;
  description: string;
  difficulty: DifficultyLevel;
  language: string[];
  /** Bài không phải code (về nhà / dự án): khai loại bài, `language` rỗng. */
  starter_code?: string;
  end_time?: string;
}

interface CreateProps {
  mode?: "create";
  /** Đã chọn đủ Khoá / Lớp / Buổi (hoặc cả lớp). */
  enabled: boolean;
  /** Giao cho cả lớp, không gắn buổi: chỉ bài về nhà / dự án. */
  classWide: boolean;
  /** "Khoá / Lớp / Buổi" đích, đọc lại ngay cạnh nút tạo. */
  targetLabel: string;
  pending: boolean;
  onCreate: (values: AssignmentFormValues, reset: () => void) => void;
}

/** Kết quả lưu của chế độ sửa: bài đọc lại sau khi ghi (PUT trả về), hoặc lỗi theo ô (từ backend) / một câu chung. */
export type AssignmentEditSaveResult =
  | { saved: AssignmentResponseDTO }
  | { saved?: undefined; fieldErrors: EditFieldErrors; message?: string };

interface EditProps {
  mode: "edit";
  assignment: AssignmentResponseDTO;
  /** Bài code (có máy chấm): hiện code mẫu, giới hạn thời gian / bộ nhớ, ngôn ngữ bắt buộc. */
  isCode: boolean;
  /** Số học viên đã nộp: > 0 thì hỏi lại trước khi đổi phần ảnh hưởng tới chấm bài. */
  submissionCount: number;
  pending: boolean;
  cancelHref: string;
  onSave: (payload: AssignmentEditPayload) => Promise<AssignmentEditSaveResult>;
}

type Props = CreateProps | EditProps;

/**
 * Form giao bài (luồng Khoá → Lớp → Buổi) và form "Sửa đề" (`mode="edit"`, trang /teacher/assignments/[id]/edit) dùng chung ô
 * và luật kiểm. Chế độ sửa thêm giờ mở bài, code mẫu, giới hạn chấm, luật nộp muộn; không đổi được loại bài / lớp / buổi.
 */
export function AssignmentCreateFormCard(props: Props) {
  return props.mode === "edit" ? <EditForm {...props} /> : <CreateForm {...props} />;
}

function TypeSelect({
  value,
  options,
  onChange,
  disabled,
}: {
  value: AssignmentFormType;
  options: typeof ASSIGNMENT_TYPE_OPTIONS;
  onChange: (v: AssignmentFormType) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as AssignmentFormType)}>
      <SelectTrigger disabled={disabled}>
        {/* SelectValue dùng chung chỉ biết nhãn sau khi mở danh sách lần đầu -> tự in nhãn (QA T #4). */}
        <span>{FORM_TYPE_LABEL[value]}</span>
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            <span className="inline-flex items-center gap-2">
              {opt.icon}
              {opt.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function DifficultySelect({
  value,
  onChange,
  disabled,
}: {
  value: DifficultyLevel;
  onChange: (v: DifficultyLevel) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as DifficultyLevel)}>
      <SelectTrigger disabled={disabled}>
        <span>{DIFFICULTY_OPTIONS.find((o) => o.value === value)?.label ?? value}</span>
      </SelectTrigger>
      <SelectContent>
        {DIFFICULTY_OPTIONS.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const LANGUAGE_LABEL = "Ngôn ngữ (phân cách bởi dấu phẩy) *";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-red-600">
      {message}
    </p>
  );
}

// ─── Tạo bài ───────────────────────────────────────────────────────────────

function CreateForm({ enabled, classWide, targetLabel, pending, onCreate }: CreateProps) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<AssignmentFormType>("live_coding");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("medium");
  const [language, setLanguage] = useState("python");
  const [dueAt, setDueAt] = useState("");
  const [instructions, setInstructions] = useState("");
  // Ô hạn nộp hiểu theo GIỜ VIỆT NAM như form sửa (cùng helper), không theo múi giờ của máy.
  const dueIso = dueAt ? fromDateTimeLocalValue(dueAt) : null;
  const dueInPast = isDueDateInPast(dueIso);
  // Bài code (lập trình trực tiếp, bài tập lập trình) có ngôn ngữ và bộ test; bài về nhà / dự án không có trình chấm code nên
  // không hỏi và không lưu ngôn ngữ.
  const isCode = isCodeFormType(type);
  const typeOptions = classWide ? CLASS_WIDE_TYPE_OPTIONS : ASSIGNMENT_TYPE_OPTIONS;

  useEffect(() => {
    if (classWide && type === "live_coding") setType("homework");
  }, [classWide, type]);

  const reset = () => {
    setTitle("");
    setType(classWide ? "homework" : "live_coding");
    setDifficulty("medium");
    setLanguage("python");
    setDueAt("");
    setInstructions("");
  };

  const canSubmit =
    enabled &&
    !!title.trim() &&
    !isBlankHtml(instructions) &&
    !(isCode && !language.trim()) &&
    !(dueAt && !dueIso) &&
    !dueInPast &&
    !pending;

  const submit = () => {
    if (!canSubmit) return;
    onCreate(
      {
        type: backendTypeOf(type),
        title: title.trim(),
        description: instructions.trim(),
        difficulty,
        language: isCode ? language.split(",").map((l) => l.trim()).filter(Boolean) : [],
        starter_code: isCode ? undefined : NON_CODE_ASSIGNMENT_STARTER_CODE,
        end_time: dueIso ?? undefined,
      },
      reset
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">4) Giao bài tập</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="assignment-title">Tên bài tập *</Label>
          <Input
            id="assignment-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Lập trình trực tiếp: JSX nâng cao"
            disabled={!enabled}
          />
        </div>

        <div className="space-y-2">
          <Label>Loại bài tập</Label>
          <TypeSelect value={type} options={typeOptions} onChange={setType} disabled={!enabled} />
        </div>

        <div className="space-y-2">
          <Label>Độ khó</Label>
          <DifficultySelect value={difficulty} onChange={setDifficulty} disabled={!enabled} />
        </div>

        {isCode && (
          <div className="space-y-2">
            <Label htmlFor="assignment-language">{LANGUAGE_LABEL}</Label>
            <Input
              id="assignment-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="VD: python,cpp"
              disabled={!enabled}
            />
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="assignment-due">Hạn nộp</Label>
          <Input
            id="assignment-due"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            disabled={!enabled}
            aria-invalid={dueInPast || undefined}
            aria-describedby={dueInPast ? "assignment-due-error" : undefined}
          />
          <FieldError id="assignment-due-error" message={dueInPast ? DUE_DATE_IN_PAST_MESSAGE : undefined} />
        </div>

        <div className="space-y-2 md:col-span-2">
          <Label id="assignment-instructions-label" htmlFor="assignment-instructions">
            Yêu cầu chi tiết *
          </Label>
          {enabled ? (
            <TiptapEditor
              id="assignment-instructions"
              ariaLabelledBy="assignment-instructions-label"
              value={instructions}
              onChange={setInstructions}
              placeholder="Mô tả tiêu chí chấm, yêu cầu đầu ra, deadline..."
              minHeight={150}
            />
          ) : (
            <div className="h-[150px] rounded-xl border border-border bg-muted/50" />
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <p className="text-sm text-muted-foreground" data-testid="assignment-target-line">
            Giao cho: <span className="font-medium text-foreground">{targetLabel}</span>
          </p>
          <Button
            className="h-auto min-h-10 max-w-full whitespace-normal text-center"
            onClick={submit}
            disabled={!canSubmit}
          >
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
            {classWide ? "Tạo bài tập cho cả lớp" : "Tạo bài tập cho buổi học này"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Sửa đề ────────────────────────────────────────────────────────────────

const UNSAVED_MESSAGE = "Bạn có thay đổi chưa lưu. Rời trang thì các thay đổi này sẽ mất.";

function EditForm({ assignment, isCode, submissionCount, pending, cancelHref, onSave }: EditProps) {
  const router = useRouter();
  const [baseline, setBaseline] = useState<AssignmentEditDraft>(() => draftFromAssignment(assignment));
  const [draft, setDraft] = useState<AssignmentEditDraft>(baseline);
  const [errors, setErrors] = useState<EditFieldErrors>({});
  const [status, setStatus] = useState<string | null>(null);
  const [confirmPayload, setConfirmPayload] = useState<AssignmentEditPayload | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const dirty = Object.keys(buildEditPayload(baseline, draft, { isCode })).length > 0;

  // Bài đọc lại từ server (sau khi lưu, hoặc tab khác vừa sửa) khi form chưa có thay đổi: lấy làm mốc mới.
  useEffect(() => {
    if (dirty) return;
    const fresh = draftFromAssignment(assignment);
    setBaseline(fresh);
    setDraft(fresh);
    // Chỉ chạy khi bài đổi; `dirty` đọc tại thời điểm đó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignment]);

  // Đóng tab / tải lại khi còn thay đổi chưa lưu: trình duyệt hỏi lại.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = UNSAVED_MESSAGE;
      return UNSAVED_MESSAGE;
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const set = <K extends EditField>(field: K, value: AssignmentEditDraft[K]) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
    setStatus(null);
  };

  const save = async (payload: AssignmentEditPayload) => {
    const result = await onSave(payload);
    if (result.saved) {
      // Mốc mới = đúng bài server trả về sau khi ghi (giá trị đã chuẩn hoá), không phải bản nháp trên form.
      const fresh = draftFromAssignment(result.saved);
      setBaseline(fresh);
      setDraft(fresh);
      setErrors({});
      setStatus("Đã lưu thay đổi.");
      return;
    }
    setErrors(result.fieldErrors);
    setStatus(result.message ?? (Object.keys(result.fieldErrors).length > 0 ? "Chưa lưu được: hãy sửa các ô được đánh dấu." : null));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateEditDraft(draft, baseline, { isCode });
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setStatus("Chưa lưu được: hãy sửa các ô được đánh dấu.");
      return;
    }
    const payload = buildEditPayload(baseline, draft, { isCode });
    if (Object.keys(payload).length === 0) {
      setStatus("Chưa có thay đổi nào.");
      return;
    }
    if (submissionCount > 0 && touchesJudging(payload)) {
      setConfirmPayload(payload);
      return;
    }
    void save(payload);
  };

  const leave = () => {
    if (dirty) setConfirmLeave(true);
    else router.push(cancelHref);
  };

  const err = (field: EditField) => errors[field];
  const currentLanguages = parseLanguages(draft.language);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Đề bài</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="grid gap-3 md:grid-cols-2" aria-label="Sửa đề bài">
          <div className="space-y-2 md:col-span-2">
            <Input
              id="assignment-title"
              label="Tên bài tập *"
              value={draft.title}
              onChange={(e) => set("title", e.target.value)}
              error={err("title")}
            />
          </div>

          <div className="space-y-2">
            <Label>Loại bài tập</Label>
            <p className="text-sm">
              {TYPE_LABEL[assignment.type] ?? assignment.type}
              <span className="block text-xs text-muted-foreground">Không đổi được loại bài, lớp hay buổi sau khi tạo.</span>
            </p>
          </div>

          <div className="space-y-2">
            <Label>Độ khó</Label>
            <DifficultySelect value={draft.difficulty} onChange={(v) => set("difficulty", v)} />
          </div>

          <div className="space-y-2 md:col-span-2">
            {isCode ? (
              <Input
                id="assignment-language"
                label={LANGUAGE_LABEL}
                value={draft.language}
                onChange={(e) => set("language", e.target.value)}
                placeholder="VD: python,cpp"
                error={err("language")}
                helperText="Ngôn ngữ có máy chấm (không dùng json / text)."
              />
            ) : (
              currentLanguages.length > 0 && (
                <>
                  <Label>Ngôn ngữ</Label>
                  <p className="text-sm" data-testid="assignment-language-readonly">
                    {currentLanguages.join(", ")}
                    <span className="block text-xs text-muted-foreground">Bài không chấm code nên không đổi ngôn ngữ ở đây.</span>
                  </p>
                </>
              )
            )}
          </div>

          <div className="space-y-2">
            <Input
              id="assignment-start"
              type="datetime-local"
              label="Giờ mở bài"
              value={draft.startAt}
              onChange={(e) => set("startAt", e.target.value)}
              error={err("startAt")}
              helperText="Giờ Việt Nam. Để trống nếu chưa đặt."
            />
          </div>

          <div className="space-y-2">
            <Input
              id="assignment-due"
              type="datetime-local"
              label="Hạn nộp"
              value={draft.dueAt}
              onChange={(e) => set("dueAt", e.target.value)}
              error={err("dueAt")}
              helperText="Giờ Việt Nam. Muốn dời hạn cho cả lớp sau khi giao, dùng “Gia hạn chung”."
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label id="assignment-instructions-label" htmlFor="assignment-instructions">
              Yêu cầu chi tiết *
            </Label>
            <TiptapEditor
              id="assignment-instructions"
              ariaLabelledBy="assignment-instructions-label"
              ariaInvalid={!!err("description")}
              ariaDescribedBy={err("description") ? "assignment-instructions-error" : undefined}
              value={draft.description}
              onChange={(v) => set("description", v)}
              placeholder="Mô tả tiêu chí chấm, yêu cầu đầu ra, deadline..."
              minHeight={150}
            />
            <FieldError id="assignment-instructions-error" message={err("description")} />
          </div>

          {isCode && (
            <>
              <div className="space-y-2 md:col-span-2">
                <Textarea
                  id="assignment-starter-code"
                  label="Code mẫu"
                  value={draft.starterCode}
                  onChange={(e) => set("starterCode", e.target.value)}
                  rows={6}
                  className="font-mono text-sm"
                  spellCheck={false}
                  error={err("starterCode")}
                />
              </div>
              <div className="space-y-2">
                <Input
                  id="assignment-time-limit"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={TIME_LIMIT_MAX_SECONDS}
                  label="Giới hạn thời gian (giây mỗi test)"
                  value={draft.timeLimit}
                  onChange={(e) => set("timeLimit", e.target.value)}
                  error={err("timeLimit")}
                  helperText={`Từ 1 đến ${TIME_LIMIT_MAX_SECONDS} giây.`}
                />
              </div>
              <div className="space-y-2">
                <Input
                  id="assignment-memory-limit"
                  type="number"
                  inputMode="numeric"
                  label="Giới hạn bộ nhớ (MB)"
                  value={draft.memoryLimit}
                  onChange={(e) => set("memoryLimit", e.target.value)}
                  error={err("memoryLimit")}
                />
              </div>
            </>
          )}

          <fieldset className="space-y-3 md:col-span-2">
            <legend className="text-sm font-medium">Nộp muộn</legend>
            <Label className="flex items-center gap-2 font-normal">
              <Checkbox checked={draft.allowLate} onCheckedChange={(v) => set("allowLate", v === true)} />
              Cho nộp muộn (trừ điểm theo phần trăm)
            </Label>
            <div className="grid gap-3 md:grid-cols-3">
              <Input
                id="assignment-late-penalty"
                type="number"
                inputMode="numeric"
                label="Trừ điểm nộp muộn (%)"
                value={draft.latePenalty}
                onChange={(e) => set("latePenalty", e.target.value)}
                disabled={!draft.allowLate}
                error={draft.allowLate ? err("latePenalty") : undefined}
              />
              <Input
                id="assignment-max-late-days"
                type="number"
                inputMode="numeric"
                label="Nộp muộn tối đa (ngày)"
                value={draft.maxLateDays}
                onChange={(e) => set("maxLateDays", e.target.value)}
                disabled={!draft.allowLate}
                error={draft.allowLate ? err("maxLateDays") : undefined}
                helperText="0 = không giới hạn."
              />
              <Input
                id="assignment-grace"
                type="number"
                inputMode="numeric"
                label="Ân hạn (phút)"
                value={draft.graceMinutes}
                onChange={(e) => set("graceMinutes", e.target.value)}
                error={err("graceMinutes")}
                helperText="Nộp trong khoảng này sau hạn vẫn tính đúng hạn."
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-2 md:col-span-2">
            <Button type="submit" isLoading={pending} disabled={pending || !dirty}>
              Lưu thay đổi
            </Button>
            <Button type="button" variant="ghost" onClick={leave}>
              Quay lại bài tập
            </Button>
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {status}
            </p>
          </div>
        </form>

        <ConfirmDialog
          open={confirmPayload !== null}
          onOpenChange={(open) => !open && !pending && setConfirmPayload(null)}
          title="Đã có bài nộp, vẫn lưu đề?"
          description={`Đã có ${submissionCount} học viên nộp bài. Bài nộp cũ giữ kết quả chấm theo đề cũ, không tự chấm lại; muốn chấm lại theo giới hạn mới, dùng “Chấm lại” ở tab Cài đặt.`}
          confirmLabel="Vẫn lưu"
          pending={pending}
          onConfirm={() => {
            const payload = confirmPayload;
            setConfirmPayload(null);
            if (payload) void save(payload);
          }}
        />
        <ConfirmDialog
          open={confirmLeave}
          onOpenChange={setConfirmLeave}
          title="Bỏ thay đổi chưa lưu?"
          description={UNSAVED_MESSAGE}
          confirmLabel="Bỏ thay đổi"
          cancelLabel="Ở lại"
          destructive
          onConfirm={() => {
            setConfirmLeave(false);
            router.push(cancelHref);
          }}
        />
      </CardContent>
    </Card>
  );
}
