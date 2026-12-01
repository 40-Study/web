"use client";

import { useState, useCallback } from "react";
import {
  FileQuestion,
  Code2,
  FileText,
  Plus,
  Trash2,
  GripVertical,
  Check,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// ─── Types ─────────────────────────────────────────────────────────────────

export type ExerciseType = "quiz" | "code" | "essay";

// Quiz types
export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: QuizOption[];
  correctOptionId: string;
}

export interface QuizFormData {
  type: "quiz";
  title: string;
  questions: QuizQuestion[];
  timeLimit: number; // seconds
}

// Code types
export interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface CodeFormData {
  type: "code";
  title: string;
  description: string;
  language: string;
  autoGrade: boolean;
  testCases: TestCase[];
  solutionCode: string;
}

// Essay types
export interface EssayFormData {
  type: "essay";
  title: string;
  question: string;
  minWords?: number;
  maxWords?: number;
  timeLimit: number; // seconds
}

export type ExerciseFormData = QuizFormData | CodeFormData | EssayFormData;

interface ExerciseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: ExerciseFormData) => void;
  isLoading?: boolean;
  lessonId?: string;
}

// ─── Constants ─────────────────────────────────────────────────────────────

const LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "go", label: "Go" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "c", label: "C" },
];

// ─── Helper functions ──────────────────────────────────────────────────────

function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

function createEmptyQuestion(): QuizQuestion {
  return {
    id: generateId(),
    question: "",
    options: [
      { id: generateId(), text: "" },
      { id: generateId(), text: "" },
      { id: generateId(), text: "" },
      { id: generateId(), text: "" },
    ],
    correctOptionId: "",
  };
}

function createEmptyTestCase(): TestCase {
  return {
    id: generateId(),
    input: "",
    expectedOutput: "",
    isHidden: false,
  };
}

// ─── Component ─────────────────────────────────────────────────────────────

export function ExerciseModal({
  open,
  onOpenChange,
  onSubmit,
  isLoading = false,
}: ExerciseModalProps) {
  const [exerciseType, setExerciseType] = useState<ExerciseType | null>(null);

  // Quiz state
  const [quizForm, setQuizForm] = useState<QuizFormData>({
    type: "quiz",
    title: "",
    questions: [createEmptyQuestion()],
    timeLimit: 300,
  });

  // Code state
  const [codeForm, setCodeForm] = useState<CodeFormData>({
    type: "code",
    title: "",
    description: "",
    language: "javascript",
    autoGrade: true,
    testCases: [createEmptyTestCase()],
    solutionCode: "",
  });

  // Essay state
  const [essayForm, setEssayForm] = useState<EssayFormData>({
    type: "essay",
    title: "",
    question: "",
    minWords: 50,
    maxWords: 500,
    timeLimit: 600,
  });

  const handleBack = useCallback(() => {
    setExerciseType(null);
  }, []);

  const handleSubmit = useCallback(() => {
    if (exerciseType === "quiz") {
      onSubmit(quizForm);
    } else if (exerciseType === "code") {
      onSubmit(codeForm);
    } else if (exerciseType === "essay") {
      onSubmit(essayForm);
    }
  }, [exerciseType, quizForm, codeForm, essayForm, onSubmit]);

  // Quiz handlers
  const addQuestion = useCallback(() => {
    setQuizForm((prev) => ({
      ...prev,
      questions: [...prev.questions, createEmptyQuestion()],
    }));
  }, []);

  const removeQuestion = useCallback((qId: string) => {
    setQuizForm((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== qId),
    }));
  }, []);

  const updateQuestion = useCallback(
    (qId: string, field: keyof QuizQuestion, value: unknown) => {
      setQuizForm((prev) => ({
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === qId ? { ...q, [field]: value } : q
        ),
      }));
    },
    []
  );

  const updateOption = useCallback((qId: string, optId: string, text: string) => {
    setQuizForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === qId
          ? {
              ...q,
              options: q.options.map((o) => (o.id === optId ? { ...o, text } : o)),
            }
          : q
      ),
    }));
  }, []);

  const addOption = useCallback((qId: string) => {
    setQuizForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === qId
          ? { ...q, options: [...q.options, { id: generateId(), text: "" }] }
          : q
      ),
    }));
  }, []);

  // Code handlers
  const addTestCase = useCallback(() => {
    setCodeForm((prev) => ({
      ...prev,
      testCases: [...prev.testCases, createEmptyTestCase()],
    }));
  }, []);

  const removeTestCase = useCallback((tcId: string) => {
    setCodeForm((prev) => ({
      ...prev,
      testCases: prev.testCases.filter((tc) => tc.id !== tcId),
    }));
  }, []);

  const updateTestCase = useCallback(
    (tcId: string, field: keyof TestCase, value: unknown) => {
      setCodeForm((prev) => ({
        ...prev,
        testCases: prev.testCases.map((tc) =>
          tc.id === tcId ? { ...tc, [field]: value } : tc
        ),
      }));
    },
    []
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Thêm bài tập</DialogTitle>
          <DialogDescription>
            {!exerciseType
              ? "Chọn loại bài tập bạn muốn tạo"
              : exerciseType === "quiz"
              ? "Tạo bài trắc nghiệm"
              : exerciseType === "code"
              ? "Tạo bài thực hành Code"
              : "Tạo bài tự luận"}
          </DialogDescription>
        </DialogHeader>

        {/* Type Selection */}
        {!exerciseType && (
          <div className="grid grid-cols-3 gap-4 py-4">
            <TypeCard
              icon={<FileQuestion className="h-8 w-8" />}
              label="Trắc nghiệm (Quiz)"
              selected={false}
              onClick={() => setExerciseType("quiz")}
            />
            <TypeCard
              icon={<Code2 className="h-8 w-8" />}
              label="Thực hành Code"
              selected={false}
              onClick={() => setExerciseType("code")}
            />
            <TypeCard
              icon={<FileText className="h-8 w-8" />}
              label="Tự luận"
              selected={false}
              onClick={() => setExerciseType("essay")}
            />
          </div>
        )}

        {/* Quiz Form */}
        {exerciseType === "quiz" && (
          <div className="space-y-6 py-4">
            <Input
              label="Tiêu đề bài kiểm tra"
              placeholder="VD: Kiểm tra kiến thức Go cơ bản"
              value={quizForm.title}
              onChange={(e) => setQuizForm((prev) => ({ ...prev, title: e.target.value }))}
            />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                  Soạn thảo câu hỏi trắc nghiệm
                </h3>
                <span className="text-sm text-muted-foreground">
                  Tong cong: {quizForm.questions.length} cau hoi
                </span>
              </div>

              {quizForm.questions.map((q, qIdx) => (
                <div key={q.id} className="border rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <GripVertical className="h-5 w-5 text-muted-foreground mt-2.5 cursor-grab" />
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-muted-foreground">
                          Cau hoi {qIdx + 1}
                        </span>
                        {quizForm.questions.length > 1 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Xoá câu hỏi ${qIdx + 1}`}
                            onClick={() => removeQuestion(q.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                      <Input
                        placeholder="Nhập câu hỏi..."
                        value={q.question}
                        onChange={(e) => updateQuestion(q.id, "question", e.target.value)}
                      />

                      {/* Options */}
                      <div className="space-y-2">
                        {q.options.map((opt) => (
                          <div key={opt.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateQuestion(q.id, "correctOptionId", opt.id)}
                              className={cn(
                                "flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors",
                                q.correctOptionId === opt.id
                                  ? "border-primary-600 bg-primary-600 text-white"
                                  : "border-input hover:border-primary-400"
                              )}
                            >
                              {q.correctOptionId === opt.id && (
                                <Check className="h-3 w-3" />
                              )}
                            </button>
                            <Input
                              placeholder="Nhập phương án..."
                              value={opt.text}
                              onChange={(e) => updateOption(q.id, opt.id, e.target.value)}
                              className="flex-1"
                            />
                          </div>
                        ))}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => addOption(q.id)}
                          className="text-primary-600 dark:text-primary-400"
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Thêm phương án
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <Button variant="outline" onClick={addQuestion} className="w-full">
                <Plus className="h-4 w-4 mr-2" />
                Thêm câu hỏi mới
              </Button>
            </div>
          </div>
        )}

        {/* Code Form */}
        {exerciseType === "code" && (
          <div className="space-y-6 py-4">
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <label className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                  Cấu hình bài tập sandbox
                </label>
              </div>
              <Select
                value={codeForm.language}
                onValueChange={(v) => setCodeForm((prev) => ({ ...prev, language: v }))}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((lang) => (
                    <SelectItem key={lang.value} value={lang.value}>
                      {lang.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Switch
                  checked={codeForm.autoGrade}
                  onCheckedChange={(v) =>
                    setCodeForm((prev) => ({ ...prev, autoGrade: v }))
                  }
                />
                <span className="text-sm">Chấm điểm tự động</span>
              </div>
            </div>

            <Textarea
              label="Đề bài"
              placeholder="Hãy viết một function tính tổng các số chẵn trong mảng..."
              value={codeForm.description}
              onChange={(e) =>
                setCodeForm((prev) => ({ ...prev, description: e.target.value }))
              }
              rows={4}
            />

            {/* Ca kiểm thử */}
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                Ca kiểm thử
              </h3>
              {codeForm.testCases.map((tc, idx) => (
                <div key={tc.id} className="border rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-primary-600 dark:text-primary-400">
                      Test case #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateTestCase(tc.id, "isHidden", !tc.isHidden)}
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                      >
                        {tc.isHidden ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                        {tc.isHidden ? "An" : "Hien"}
                      </button>
                      {codeForm.testCases.length > 1 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Xoá test case"
                          onClick={() => removeTestCase(tc.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Textarea
                      label="Dữ liệu đầu vào"
                      placeholder="Nhập đầu vào (ví dụ: [1, 2, 3, 4, 5, 6])"
                      value={tc.input}
                      onChange={(e) => updateTestCase(tc.id, "input", e.target.value)}
                      rows={2}
                    />
                    <Textarea
                      label="Kết quả đầu ra mong đợi"
                      placeholder="Nhập đầu ra mong đợi (ví dụ: 12)"
                      value={tc.expectedOutput}
                      onChange={(e) =>
                        updateTestCase(tc.id, "expectedOutput", e.target.value)
                      }
                      rows={2}
                    />
                  </div>
                </div>
              ))}
              <Button variant="outline" onClick={addTestCase} className="w-full">
                <Plus className="h-4 w-4 mr-2" />
                Thêm ca kiểm thử mới
              </Button>
            </div>

            {/* Solution */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                  Lời giải
                </label>
                <button className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
                  <EyeOff className="h-4 w-4" />
                  Ẩn lời giải
                </button>
              </div>
              <div className="bg-[#1e1e1e] rounded-xl p-4 font-mono text-sm">
                <Textarea
                  placeholder="function calculateEvenSum(numbers) {&#10;  return numbers.reduce((sum, n) => {&#10;    return n % 2 === 0 ? sum + n : sum;&#10;  }, 0);&#10;}"
                  value={codeForm.solutionCode}
                  onChange={(e) =>
                    setCodeForm((prev) => ({ ...prev, solutionCode: e.target.value }))
                  }
                  rows={6}
                  className="bg-transparent border-none text-green-400 placeholder:text-muted-foreground resize-y"
                />
              </div>
            </div>
          </div>
        )}

        {/* Essay Form */}
        {exerciseType === "essay" && (
          <div className="space-y-6 py-4">
            <Input
              label="Tiêu đề bài tự luận"
              placeholder="VD: Phân tích ưu và nhược điểm của Go"
              value={essayForm.title}
              onChange={(e) =>
                setEssayForm((prev) => ({ ...prev, title: e.target.value }))
              }
            />

            <Textarea
              label="Đề bài"
              placeholder="Hãy trình bày chi tiết về các ưu điểm và nhược điểm của ngôn ngữ Go..."
              value={essayForm.question}
              onChange={(e) =>
                setEssayForm((prev) => ({ ...prev, question: e.target.value }))
              }
              rows={4}
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                type="number"
                label="Số từ tối thiểu"
                placeholder="50"
                value={essayForm.minWords || ""}
                onChange={(e) =>
                  setEssayForm((prev) => ({
                    ...prev,
                    minWords: e.target.value ? Number(e.target.value) : undefined,
                  }))
                }
              />
              <Input
                type="number"
                label="Số từ tối đa"
                placeholder="500"
                value={essayForm.maxWords || ""}
                onChange={(e) =>
                  setEssayForm((prev) => ({
                    ...prev,
                    maxWords: e.target.value ? Number(e.target.value) : undefined,
                  }))
                }
              />
            </div>

            <div>
              <label className="text-sm font-medium text-muted-foreground uppercase tracking-wide">
                Thời gian làm bài (phút)
              </label>
              <Select
                value={String(essayForm.timeLimit / 60)}
                onValueChange={(v) =>
                  setEssayForm((prev) => ({ ...prev, timeLimit: Number(v) * 60 }))
                }
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5 phút</SelectItem>
                  <SelectItem value="10">10 phút</SelectItem>
                  <SelectItem value="15">15 phút</SelectItem>
                  <SelectItem value="20">20 phút</SelectItem>
                  <SelectItem value="30">30 phút</SelectItem>
                  <SelectItem value="45">45 phút</SelectItem>
                  <SelectItem value="60">60 phút</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {exerciseType && (
          <DialogFooter className="flex items-center justify-between sm:justify-between">
            <Button variant="ghost" onClick={handleBack}>
              Quay lại
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Huy
              </Button>
              <Button onClick={handleSubmit} isLoading={isLoading}>
                Lưu bài tập
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Type Card Sub-component ───────────────────────────────────────────────

interface TypeCardProps {
  icon: React.ReactNode;
  label: string;
  selected: boolean;
  onClick: () => void;
}

function TypeCard({ icon, label, selected, onClick }: TypeCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-center justify-center gap-3 p-6 rounded-xl border-2 transition-all hover:shadow-md",
        selected
          ? "border-primary-600 bg-primary-50 text-primary-700 dark:bg-primary-500/10 dark:text-primary-300"
          : "border-input hover:border-primary-300 dark:hover:border-primary-500/30"
      )}
    >
      <div className="p-3 rounded-xl bg-primary-100 text-primary-600 dark:bg-primary-500/15 dark:text-primary-400">{icon}</div>
      <span className="text-sm font-medium">{label}</span>
    </button>
  );
}

export default ExerciseModal;
