"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { TiptapEditor } from "@/components/editor";
import type { AssignmentType, DifficultyLevel } from "@/services/assignment.service";
import { DUE_DATE_IN_PAST_MESSAGE, isDueDateInPast } from "./assignment-due-date";
import { ASSIGNMENT_TYPE_OPTIONS, CLASS_WIDE_TYPE_OPTIONS, DIFFICULTY_OPTIONS, TYPE_LABEL } from "./assignment-type-options";

export interface AssignmentFormValues {
  type: AssignmentType;
  title: string;
  description: string;
  difficulty: DifficultyLevel;
  language: string[];
  end_time?: string;
}

interface Props {
  /** Đã chọn đủ Khoá / Lớp / Buổi (hoặc cả lớp). */
  enabled: boolean;
  /** Giao cho cả lớp, không gắn buổi: chỉ bài về nhà / dự án. */
  classWide: boolean;
  /** "Khoá / Lớp / Buổi" đích, đọc lại ngay cạnh nút tạo. */
  targetLabel: string;
  pending: boolean;
  onCreate: (values: AssignmentFormValues, reset: () => void) => void;
}

export function AssignmentCreateFormCard({ enabled, classWide, targetLabel, pending, onCreate }: Props) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<AssignmentType>("live_coding");
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("medium");
  const [language, setLanguage] = useState("python");
  const [dueAt, setDueAt] = useState("");
  const [instructions, setInstructions] = useState("");
  const dueInPast = isDueDateInPast(dueAt);
  // Q5-T11: ngôn ngữ chỉ bắt buộc với bài lập trình; bài về nhà / dự án không có trình chấm code.
  const languageRequired = type === "live_coding";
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
    enabled && !!title.trim() && !!instructions.trim() && !(languageRequired && !language.trim()) && !dueInPast && !pending;

  const submit = () => {
    if (!canSubmit) return;
    onCreate(
      {
        type,
        title: title.trim(),
        description: instructions.trim(),
        difficulty,
        language: language.split(",").map((l) => l.trim()).filter(Boolean),
        end_time: dueAt ? new Date(dueAt).toISOString() : undefined,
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
          <Select value={type} onValueChange={(v) => setType(v as AssignmentType)}>
            <SelectTrigger disabled={!enabled}>
              {/* SelectValue dùng chung chỉ biết nhãn sau khi mở danh sách lần đầu -> tự in nhãn (QA T #4). */}
              <span>{TYPE_LABEL[type]}</span>
            </SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-1.5rem)]">
              {typeOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  <span className="inline-flex items-center gap-2">
                    {opt.icon}
                    {opt.label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Độ khó</Label>
          <Select value={difficulty} onValueChange={(v) => setDifficulty(v as DifficultyLevel)}>
            <SelectTrigger disabled={!enabled}>
              <span>{DIFFICULTY_OPTIONS.find((o) => o.value === difficulty)?.label ?? difficulty}</span>
            </SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-1.5rem)]">
              {DIFFICULTY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="assignment-language">
            {languageRequired ? "Ngôn ngữ (phân cách bởi dấu phẩy) *" : "Ngôn ngữ (không bắt buộc, phân cách bởi dấu phẩy)"}
          </Label>
          <Input
            id="assignment-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="VD: python,cpp"
            disabled={!enabled}
          />
        </div>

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
          {dueInPast && (
            <p id="assignment-due-error" role="alert" className="text-xs text-red-600">
              {DUE_DATE_IN_PAST_MESSAGE}
            </p>
          )}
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
