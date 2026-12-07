"use client";

/**
 * Câu hỏi của bài trắc nghiệm ở màn "Sửa đề": xem, thêm, sửa, xoá câu hỏi và chọn đáp án đúng. Lưu = PUT starter_code (bài nộp cũ
 * giữ điểm đã chấm, nên khi đã có bài nộp thì hỏi lại trước). `readOnly` (người chỉ xem): chỉ liệt kê, không sửa.
 */

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { getErrorMessage } from "@/lib/error-messages";
import { useUpdateAssignmentContent } from "@/hooks/queries/use-assignment-manage";
import { ActionStatus } from "../assignment-actions";
import {
  ANSWER_LETTERS,
  buildQuizStarterCode,
  emptyQuestion,
  questionsChanged,
  questionsFromStarterCode,
  validateQuestions,
  type McQuestionDraft,
} from "./quiz-question-values";

interface Props {
  assignmentId: string;
  /** `starter_code` hiện tại của bài (JSON câu hỏi). */
  starterCode: string;
  submissionCount: number;
  readOnly?: boolean;
}

export function AssignmentQuizQuestions({ assignmentId, starterCode, submissionCount, readOnly = false }: Props) {
  const save = useUpdateAssignmentContent();
  const [saved, setSaved] = useState(() => questionsFromStarterCode(starterCode));
  const [questions, setQuestions] = useState<McQuestionDraft[]>(saved);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const dirty = questionsChanged(saved, questions);

  const patch = (index: number, next: Partial<McQuestionDraft>) => {
    setQuestions((list) => list.map((q, i) => (i === index ? { ...q, ...next } : q)));
    setStatus(null);
    setError(null);
  };
  const setAnswer = (qi: number, ai: number, value: string) => {
    const answers = [...questions[qi].answers] as McQuestionDraft["answers"];
    answers[ai] = value;
    patch(qi, { answers });
  };

  const commit = async () => {
    try {
      await save.mutateAsync({ assignmentId, payload: { starter_code: buildQuizStarterCode(questions) } });
      setSaved(questions);
      setStatus("Đã lưu câu hỏi.");
      toast.success("Đã lưu câu hỏi.");
    } catch (e) {
      const message = getErrorMessage(e, "Không lưu được câu hỏi");
      setError(message);
      toast.error(message);
    }
  };

  const submit = () => {
    const invalid = validateQuestions(questions);
    setError(invalid);
    if (invalid) return;
    if (submissionCount > 0) setConfirming(true);
    else void commit();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Câu hỏi trắc nghiệm ({questions.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {questions.map((q, qi) => (
          <fieldset key={qi} className="space-y-2 border-b pb-4 last:border-b-0" disabled={readOnly}>
            <legend className="sr-only">Câu {qi + 1}</legend>
            <div className="flex items-start gap-2">
              <Textarea
                label={`Câu ${qi + 1}`}
                rows={2}
                value={q.question}
                onChange={(e) => patch(qi, { question: e.target.value })}
                className="flex-1"
              />
              {!readOnly && questions.length > 1 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="mt-6"
                  aria-label={`Xoá câu ${qi + 1}`}
                  onClick={() => {
                    setQuestions((list) => list.filter((_, i) => i !== qi));
                    setStatus(null);
                    setError(null);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <RadioGroup
              value={String(q.correctIndex)}
              onValueChange={(v) => patch(qi, { correctIndex: Number(v) })}
              className="md:grid-cols-2"
              aria-label={`Đáp án đúng của câu ${qi + 1}`}
              disabled={readOnly}
            >
              {q.answers.map((answer, ai) => (
                <div key={ai} className="flex items-end gap-2">
                  <RadioGroupItem
                    value={String(ai)}
                    className="mb-3"
                    aria-label={`Đáp án đúng của câu ${qi + 1}: ${ANSWER_LETTERS[ai]}`}
                  />
                  <Input
                    label={`Đáp án ${ANSWER_LETTERS[ai]}${q.correctIndex === ai ? " (đúng)" : ""}`}
                    value={answer}
                    onChange={(e) => setAnswer(qi, ai, e.target.value)}
                    className="flex-1"
                  />
                </div>
              ))}
            </RadioGroup>
          </fieldset>
        ))}

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setQuestions((list) => [...list, emptyQuestion()]);
                setStatus(null);
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Thêm câu hỏi
            </Button>
            <Button type="button" onClick={submit} isLoading={save.isPending} disabled={save.isPending || !dirty}>
              Lưu câu hỏi
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <ActionStatus message={status} />
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => !open && !save.isPending && setConfirming(false)}
        title="Đã có bài nộp, vẫn lưu câu hỏi?"
        description={`Đã có ${submissionCount} học viên nộp bài. Bài nộp cũ giữ điểm đã chấm theo đề cũ, không tự chấm lại; chỉ bài nộp mới tính theo câu hỏi mới.`}
        confirmLabel="Vẫn lưu"
        pending={save.isPending}
        onConfirm={() => {
          setConfirming(false);
          void commit();
        }}
      />
    </Card>
  );
}
