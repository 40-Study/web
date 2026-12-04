"use client";

/**
 * Form tạo/sửa cuộc thi của GIẢNG VIÊN. Không có ô voucher (contract §7: giảng viên không được gắn
 * voucher — admin gắn lúc duyệt). Bước 1: chọn hoặc tạo bài trắc nghiệm; bước 2: lịch, giải.
 */

import { useState } from "react";

import { CodeProblemBuilder, emptyCodeProblem } from "./code-problem-builder";
import { QuizBuilder } from "@/components/contest-manage/quiz-builder";
import { PrizeEditor } from "@/components/contest-manage/prize-editor";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useContestQuizOptions } from "@/hooks/queries/use-contest-manage";
import {
  toUpsertRequest,
  validateContestForm,
  type ContestFormErrors,
  type ContestFormValues,
} from "@/lib/contest-manage/form";
import type { ContestQuizBrief, ContestUpsertRequest } from "@/types/contest";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { OptionSelect } from "@/components/admin/option-select";
import { Label } from "@/components/ui/label";

interface ContestFormProps {
  initialValues: ContestFormValues;
  /** Quiz đang gắn (khi sửa) — quiz-options không liệt kê quiz đã gắn cuộc thi nên phải thêm vào. */
  currentQuiz?: ContestQuizBrief | null;
  submitLabel: string;
  isPending?: boolean;
  onSubmit: (body: ContestUpsertRequest) => void;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
      {message}
    </p>
  );
}

export function ContestForm({
  initialValues,
  currentQuiz,
  submitLabel,
  isPending,
  onSubmit,
}: ContestFormProps) {
  const [values, setValues] = useState<ContestFormValues>(initialValues);
  const [errors, setErrors] = useState<ContestFormErrors>({});
  const [buildingQuiz, setBuildingQuiz] = useState(false);
  const quizOptions = useContestQuizOptions(values.type !== "CODING");

  const set = <K extends keyof ContestFormValues>(key: K, value: ContestFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const options = [
    ...(currentQuiz ? [currentQuiz] : []),
    ...(quizOptions.data ?? []).filter((q) => q.id !== currentQuiz?.id),
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateContestForm(values, new Date(), { allowVoucher: false });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    onSubmit(toUpsertRequest(values));
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6" data-testid="contest-form">
      <div className="flex gap-2" aria-label="Loại cuộc thi">
        {(
          [
            ["QUIZ", "Trắc nghiệm"],
            ["CODING", "Lập trình · Judge0"],
          ] as const
        ).map(([type, label]) => (
          <Button
            key={type}
            type="button"
            variant={(values.type ?? "QUIZ") === type ? "default" : "outline"}
            disabled={Boolean(currentQuiz) || Boolean(initialValues.type)}
            onClick={() =>
              setValues((v) => ({
                ...v,
                type,
                problems: type === "CODING" ? (v.problems ?? [emptyCodeProblem()]) : v.problems,
                prizes: [],
                certificate_min_percentage: "",
              }))
            }
          >
            {label}
          </Button>
        ))}
      </div>
      {values.type === "CODING" ? (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">1. Đề lập trình</h2>
          <CodeProblemBuilder value={values.problems ?? []} onChange={(v) => set("problems", v)} />
          <FieldError id="err-problems" message={errors.problems} />
        </section>
      ) : (
        <section className="space-y-3 rounded-xl border bg-card p-4 dark:border-gray-800">
          <h2 className="font-semibold">1. Bài trắc nghiệm</h2>
          <p className="text-xs text-muted-foreground">
            Chỉ dùng bài trắc nghiệm riêng cho cuộc thi (không gắn bài học), có ít nhất 1 câu, không
            có câu tự luận và chưa ai làm. Sau khi gửi duyệt, đề bị khoá không sửa được.
          </p>
          {quizOptions.isError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              Không tải được danh sách bài trắc nghiệm.{" "}
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-sm text-red-600 underline dark:text-red-400"
                onClick={() => quizOptions.refetch()}
              >
                Thử lại
              </Button>
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <OptionSelect
              value={values.quiz_id}
              onValueChange={(next) => set("quiz_id", next)}
              aria-label="Chọn bài trắc nghiệm"
              aria-describedby="err-quiz"
              data-testid="quiz-select"
              disabled={quizOptions.isLoading}
              options={[
                { value: "", label: quizOptions.isLoading ? "Đang tải..." : "Chọn bài trắc nghiệm" },
                ...options.map((q) => ({ value: q.id, label: `${q.title} (${q.question_count} câu)` })),
              ]}
            />
            {!buildingQuiz && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setBuildingQuiz(true)}
                data-testid="open-quiz-builder"
              >
                Tạo bài mới
              </Button>
            )}
          </div>
          {!quizOptions.isLoading && options.length === 0 && !buildingQuiz && (
            <p className="text-sm text-muted-foreground">
              Bạn chưa có bài trắc nghiệm đủ điều kiện. Hãy tạo bài mới.
            </p>
          )}
          <FieldError id="err-quiz" message={errors.quiz_id} />
          {buildingQuiz && (
            <QuizBuilder
              onCancel={() => setBuildingQuiz(false)}
              onCreated={async (quizId) => {
                setBuildingQuiz(false);
                await quizOptions.refetch();
                set("quiz_id", quizId);
              }}
            />
          )}
        </section>
      )}

      <section className="space-y-4 rounded-xl border bg-card p-4 dark:border-gray-800">
        <h2 className="font-semibold">2. Thông tin cuộc thi</h2>
        <div>
          <Label htmlFor="contest-title" className="mb-1 block text-sm font-medium leading-normal">
            Tên cuộc thi <span className="text-red-500">*</span>
          </Label>
          <Input
            id="contest-title"
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={255}
            aria-describedby="err-title"
          />
          <FieldError id="err-title" message={errors.title} />
        </div>
        <div>
          <Label htmlFor="contest-description" className="mb-1 block text-sm font-medium leading-normal">
            Mô tả
          </Label>
          <Textarea
            id="contest-description"
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            rows={3}
          />
        </div>
        <div>
          <Label htmlFor="contest-banner" className="mb-1 block text-sm font-medium leading-normal">
            Ảnh bìa (đường dẫn)
          </Label>
          <Input
            id="contest-banner"
            value={values.banner_url}
            onChange={(e) => set("banner_url", e.target.value)}
            placeholder="https://..."
          />
          <FieldError id="err-banner" message={errors.banner_url} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="contest-start" className="mb-1 block text-sm font-medium leading-normal">
              Bắt đầu <span className="text-red-500">*</span>
            </Label>
            <Input
              id="contest-start"
              type="datetime-local"
              value={values.start_time}
              onChange={(e) => set("start_time", e.target.value)}
            />
            <FieldError id="err-start" message={errors.start_time} />
          </div>
          <div>
            <Label htmlFor="contest-end" className="mb-1 block text-sm font-medium leading-normal">
              Kết thúc <span className="text-red-500">*</span>
            </Label>
            <Input
              id="contest-end"
              type="datetime-local"
              value={values.end_time}
              onChange={(e) => set("end_time", e.target.value)}
            />
            <FieldError id="err-end" message={errors.end_time} />
          </div>
          <div>
            <Label htmlFor="contest-duration" className="mb-1 block text-sm font-medium leading-normal">
              Thời lượng làm bài (phút) <span className="text-red-500">*</span>
            </Label>
            <Input
              id="contest-duration"
              type="number"
              min={1}
              max={600}
              value={values.duration_minutes}
              onChange={(e) => set("duration_minutes", e.target.value)}
            />
            <FieldError id="err-duration" message={errors.duration_minutes} />
          </div>
          <div>
            <Label htmlFor="contest-max" className="mb-1 block text-sm font-medium leading-normal">
              Số người tối đa (0 = không giới hạn)
            </Label>
            <Input
              id="contest-max"
              type="number"
              min={0}
              value={values.max_participants}
              onChange={(e) => set("max_participants", e.target.value)}
            />
            <FieldError id="err-max" message={errors.max_participants} />
          </div>
          {values.type !== "CODING" && (
            <div>
              <Label htmlFor="contest-cert" className="mb-1 block text-sm font-medium leading-normal">
                Ngưỡng % để nhận chứng nhận (bỏ trống = không phát theo ngưỡng)
              </Label>
              <Input
                id="contest-cert"
                type="number"
                min={0}
                max={100}
                value={values.certificate_min_percentage}
                onChange={(e) => set("certificate_min_percentage", e.target.value)}
              />
              <FieldError id="err-cert" message={errors.certificate_min_percentage} />
            </div>
          )}
          <div className="flex items-center gap-3 pt-6">
            <Switch
              checked={values.is_public}
              onCheckedChange={(v) => set("is_public", v)}
              aria-label="Hiện ở danh sách công khai"
            />
            <span className="text-sm">Hiện ở danh sách cuộc thi công khai</span>
          </div>
        </div>
      </section>

      {values.type !== "CODING" && (
        <section className="space-y-3 rounded-xl border bg-card p-4 dark:border-gray-800">
          <h2 className="font-semibold">3. Giải thưởng</h2>
          <p className="text-xs text-muted-foreground">
            Giảng viên chỉ trao chứng nhận theo hạng. Giải voucher do quản trị viên gắn khi duyệt.
          </p>
          <PrizeEditor
            value={values.prizes}
            onChange={(prizes) => set("prizes", prizes)}
            allowVoucher={false}
            error={errors.prizes}
          />
        </section>
      )}

      <div className="flex justify-end">
        <Button type="submit" isLoading={isPending} data-testid="contest-form-submit">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
