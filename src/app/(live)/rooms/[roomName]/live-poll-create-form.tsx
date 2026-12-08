"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CreateLivePollInput } from "@/services/live-poll.service";

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
const MAX_OPTION_CHARS = 80;
const MAX_QUESTION_CHARS = 300;

interface LivePollCreateFormProps {
  /** Trả true khi đăng thành công (form được xoá trắng). */
  onCreate: (input: CreateLivePollInput) => Promise<boolean>;
}

/** Tạo câu hỏi nhanh: một nút "Kiểm tra mức hiểu bài" (ba lựa chọn cố định) hoặc câu hỏi tự nhập với 2-6 lựa chọn. */
export function LivePollCreateForm({ onCreate }: LivePollCreateFormProps) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit = question.trim().length > 0 && filled.length >= MIN_OPTIONS && !busy;

  const submit = async (input: CreateLivePollInput) => {
    setBusy(true);
    const ok = await onCreate(input);
    setBusy(false);
    return ok;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (await submit({ kind: "choice", question: question.trim(), options: filled })) {
      setQuestion("");
      setOptions(["", ""]);
    }
  };

  const setOption = (i: number, value: string) => setOptions((prev) => prev.map((o, idx) => (idx === i ? value : o)));

  return (
    <div className="space-y-3 border-b px-3 py-3">
      <Button
        type="button"
        variant="secondary"
        className="h-11 w-full"
        disabled={busy}
        onClick={() => void submit({ kind: "understanding" })}
      >
        Kiểm tra mức hiểu bài
      </Button>
      <p className="text-xs text-muted-foreground">Một cú bấm: học sinh chọn Hiểu rồi / Hơi mơ hồ / Chưa hiểu.</p>
      <form onSubmit={onSubmit} className="space-y-2" aria-label="Tạo câu hỏi nhanh">
        <Label htmlFor="live-poll-question">Câu hỏi</Label>
        <Input
          id="live-poll-question"
          value={question}
          maxLength={MAX_QUESTION_CHARS}
          placeholder="Ví dụ: Kết quả của 2 + 2 là gì?"
          onChange={(e) => setQuestion(e.target.value)}
        />
        <fieldset className="space-y-2">
          <legend className="sr-only">Các lựa chọn</legend>
          {options.map((value, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                value={value}
                maxLength={MAX_OPTION_CHARS}
                aria-label={`Lựa chọn ${i + 1}`}
                placeholder={`Lựa chọn ${i + 1}`}
                onChange={(e) => setOption(i, e.target.value)}
              />
              {options.length > MIN_OPTIONS && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Bỏ lựa chọn ${i + 1}`}
                  onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  <X size={16} aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
        </fieldset>
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={options.length >= MAX_OPTIONS}
            onClick={() => setOptions((prev) => [...prev, ""])}
          >
            <Plus size={14} aria-hidden="true" />
            Thêm lựa chọn
          </Button>
          <Button type="submit" disabled={!canSubmit}>
            Đăng câu hỏi
          </Button>
        </div>
      </form>
    </div>
  );
}
