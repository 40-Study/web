"use client";

import { useState, useCallback, type ReactNode } from "react";
import {
  Play,
  Send,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  Lightbulb,
  Clock,
} from "lucide-react";
import { Label } from '@/components/ui/label';
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ExerciseExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface ExerciseConstraint {
  text: string;
  codeHighlights?: string[];
}

export interface ExerciseTestCase {
  id: string;
  input: string;
  expectedOutput: string;
}

export interface ExerciseData {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  description: string;
  codeHighlights?: string[]; // Words to highlight as code in description
  examples: ExerciseExample[];
  constraints: ExerciseConstraint[];
  testCases: ExerciseTestCase[];
  starterCode: string;
  solution?: string;
  supportedLanguages: { id: string; name: string; version: string }[];
}

export interface TestResult {
  caseId: string;
  passed: boolean;
  input: string;
  output: string;
  expected: string;
  runtime?: number;
}

export interface SubmitResult {
  status: "accepted" | "wrong_answer" | "time_limit" | "runtime_error" | "compile_error";
  runtime?: number;
  memory?: number;
  testResults: TestResult[];
  message?: string;
}

interface ExerciseLessonContentProps {
  exercise: ExerciseData;
  onRun?: (code: string, language: string) => Promise<TestResult[]>;
  onSubmit?: (code: string, language: string) => Promise<SubmitResult>;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function renderTextWithCode(text: string, highlights?: string[]) {
  if (!highlights || highlights.length === 0) {
    return <span>{text}</span>;
  }

  // Build regex to match any of the highlights
  const pattern = highlights.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`(${pattern})`, 'g');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        highlights.includes(part) ? (
          <code key={idx} className="px-1.5 py-0.5 mx-0.5 bg-muted text-foreground rounded font-mono text-sm">
            {part}
          </code>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}

function getDifficultyConfig(difficulty: ExerciseData["difficulty"]) {
  switch (difficulty) {
    case "easy":
      return { label: "Dễ", color: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300" };
    case "medium":
      return { label: "Trung bình", color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300" };
    case "hard":
      return { label: "Khó", color: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" };
  }
}

function getStatusConfig(status: SubmitResult["status"]) {
  switch (status) {
    case "accepted":
      return { label: "Được chấp nhận", color: "text-green-600 dark:text-green-400", icon: CheckCircle };
    case "wrong_answer":
      return { label: "Sai đáp án", color: "text-red-600 dark:text-red-400", icon: XCircle };
    case "time_limit":
      return { label: "Quá thời gian", color: "text-orange-600 dark:text-orange-400", icon: Clock };
    case "runtime_error":
      return { label: "Lỗi khi chạy", color: "text-red-600 dark:text-red-400", icon: XCircle };
    case "compile_error":
      return { label: "Lỗi biên dịch", color: "text-red-600 dark:text-red-400", icon: XCircle };
  }
}

// ─── Problem Panel Component ─────────────────────────────────────────────────

function ProblemPanel({ exercise }: { exercise: ExerciseData }) {
  const diffConfig = getDifficultyConfig(exercise.difficulty);

  return (
    <div className="flex-1 overflow-y-auto p-6 scrollbar-thin">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <span className={cn("px-2.5 py-1 rounded text-xs font-bold uppercase", diffConfig.color)}>
          {diffConfig.label}
        </span>
        <span className="text-sm text-muted-foreground">ID: {exercise.id}</span>
      </div>

      {/* Title */}
      <h1 className="text-xl font-bold text-foreground mb-4">
        Bài tập: {exercise.title}
      </h1>

      {/* Description */}
      <div className="text-foreground leading-relaxed mb-6">
        {renderTextWithCode(exercise.description, exercise.codeHighlights)}
      </div>

      {/* Examples */}
      <div className="space-y-4 mb-6">
        {exercise.examples.map((example, idx) => (
          <div key={idx}>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-2">
              <Lightbulb className="w-4 h-4 text-yellow-500" />
              Ví dụ {idx + 1}:
            </h3>
            <div className="bg-muted/50 rounded-lg p-4 space-y-2 text-sm font-mono">
              <div>
                <span className="text-muted-foreground">Input: </span>
                <span className="text-foreground">{example.input}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Output: </span>
                <span className="text-foreground">{example.output}</span>
              </div>
              {example.explanation && (
                <div className="pt-2 border-t border-border">
                  <span className="text-muted-foreground">Giải thích: </span>
                  <span className="text-foreground font-sans">{example.explanation}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Constraints */}
      <div>
        <h3 className="font-semibold text-foreground mb-3">Ràng buộc:</h3>
        <ul className="space-y-2">
          {exercise.constraints.map((constraint, idx) => (
            <li key={idx} className="text-foreground text-sm">
              {renderTextWithCode(constraint.text, constraint.codeHighlights)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ResultTabTrigger({ value, children }: { value: "testcases" | "results"; children: ReactNode }) {
  return (
    <TabsTrigger
      value={value}
      className="rounded-none border-b-2 border-transparent bg-transparent px-4 py-3 text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground data-[state=active]:border-blue-600 data-[state=active]:bg-transparent data-[state=active]:text-blue-600 data-[state=active]:shadow-none dark:data-[state=active]:border-blue-400 dark:data-[state=active]:text-blue-400"
    >
      {children}
    </TabsTrigger>
  );
}

// ─── Code Editor Panel Component ─────────────────────────────────────────────

function CodeEditorPanel({
  exercise,
  code,
  onCodeChange,
  selectedLanguage,
  onLanguageChange,
  onRun,
  onSubmit,
  isRunning,
  isSubmitting,
  testResults,
  submitResult,
  showSolution,
  onToggleSolution,
}: {
  exercise: ExerciseData;
  code: string;
  onCodeChange: (code: string) => void;
  selectedLanguage: string;
  onLanguageChange: (lang: string) => void;
  onRun: () => void;
  onSubmit: () => void;
  isRunning: boolean;
  isSubmitting: boolean;
  testResults: TestResult[] | null;
  submitResult: SubmitResult | null;
  showSolution: boolean;
  onToggleSolution: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"testcases" | "results">("testcases");
  const [selectedCase, setSelectedCase] = useState(0);

  const hasResults = testResults !== null || submitResult !== null;
  const displayResults = submitResult?.testResults || testResults || [];

  return (
    <div className="flex-1 flex flex-col bg-card rounded-2xl shadow-sm overflow-hidden relative">
      {/* Editor Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        {/* Language Selector */}
        <Select value={selectedLanguage} onValueChange={onLanguageChange}>
          <SelectTrigger
            aria-label="Ngôn ngữ bài tập"
            className="h-auto w-auto gap-2 border-0 bg-muted px-3 py-1.5 font-medium text-foreground hover:bg-muted-foreground/20"
          >
            <span className="w-2 h-2 rounded-full bg-green-500" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {exercise.supportedLanguages.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                {l.name} ({l.version})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onRun}
            disabled={isSubmitting}
            isLoading={isRunning}
            loadingText="Chạy thử"
            className="gap-2 bg-muted text-sm text-foreground hover:bg-muted-foreground/20 dark:bg-muted dark:text-foreground dark:hover:bg-muted-foreground/20"
          >
            <Play className="w-4 h-4" />
            Chạy thử
          </Button>
          <Button
            type="button"
            onClick={onSubmit}
            disabled={isRunning}
            isLoading={isSubmitting}
            loadingText="Nộp bài"
            className="gap-2 text-sm"
          >
            <Send className="w-4 h-4" />
            Nộp bài
          </Button>
        </div>
      </div>

      {/* Code Editor Area */}
      <div className="h-[280px] min-h-[200px] bg-gray-900 p-4 overflow-auto scrollbar-dark">
        <Textarea
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          aria-label="Mã nguồn bài tập"
          className="h-full min-h-0 rounded-none border-0 bg-transparent p-0 font-mono text-sm text-gray-100 hover:border-0 focus-visible:ring-0 focus-visible:ring-offset-0 dark:hover:border-0"
          placeholder="// Viết code của bạn ở đây..."
          spellCheck={false}
        />
      </div>

      {/* Resizer */}
      <div className="h-2 bg-muted flex items-center justify-center cursor-row-resize hover:bg-muted-foreground/20 transition-colors shrink-0">
        <div className="flex gap-1">
          <span className="w-1 h-1 rounded-full bg-muted-foreground" />
          <span className="w-1 h-1 rounded-full bg-muted-foreground" />
          <span className="w-1 h-1 rounded-full bg-muted-foreground" />
        </div>
      </div>

      {/* Test Results Panel */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "testcases" | "results")}
        className="flex-1 min-h-[200px] flex flex-col"
      >
        {/* Tabs */}
        <TabsList className="h-auto w-full justify-start rounded-none border-b border-border bg-transparent p-0">
          <ResultTabTrigger value="testcases">TESTCASES</ResultTabTrigger>
          <ResultTabTrigger value="results">KẾT QUẢ CHẠY THỬ</ResultTabTrigger>
        </TabsList>

        {/* Tab Content: panel luôn ứng với tab đang chọn; nội dung còn phụ thuộc đã có kết quả hay chưa. */}
        <TabsContent value={activeTab} className="mt-0 flex-1 overflow-y-auto p-4 scrollbar-thin">
          {activeTab === "testcases" && !hasResults && (
            <div className="space-y-4">
              {/* Test case buttons */}
              <ToggleGroup
                type="single"
                value={String(selectedCase)}
                onValueChange={(v) => v && setSelectedCase(Number(v))}
                aria-label="Chọn testcase"
                className="flex-wrap justify-start gap-2"
              >
                {exercise.testCases.map((tc, idx) => (
                  <ToggleGroupItem
                    key={tc.id}
                    value={String(idx)}
                    className="h-auto min-w-0 rounded-lg bg-muted px-3 py-1.5 text-muted-foreground hover:bg-muted-foreground/20 hover:text-muted-foreground data-[state=on]:bg-muted-foreground/20 data-[state=on]:text-foreground"
                  >
                    Case {idx + 1}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              {/* Selected case details */}
              {exercise.testCases[selectedCase] && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Input
                    </Label>
                    <div className="mt-1 p-3 bg-muted/50 rounded-lg font-mono text-sm text-foreground">
                      {exercise.testCases[selectedCase].input}
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Kết quả mong đợi
                    </Label>
                    <div className="mt-1 p-3 bg-muted/50 rounded-lg font-mono text-sm text-foreground">
                      {exercise.testCases[selectedCase].expectedOutput}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {(activeTab === "results" || hasResults) && (
            <div className="space-y-4">
              {/* Status header */}
              {submitResult && (
                <div className="flex items-center gap-3">
                  {(() => {
                    const config = getStatusConfig(submitResult.status);
                    const Icon = config.icon;
                    return (
                      <>
                        <span className={cn("text-lg font-bold", config.color)}>
                          {config.label}
                        </span>
                        {submitResult.runtime && (
                          <span className="text-sm text-muted-foreground">
                            Runtime: {submitResult.runtime}ms
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Test case buttons with results */}
              <ToggleGroup
                type="single"
                value={String(selectedCase)}
                onValueChange={(v) => v && setSelectedCase(Number(v))}
                aria-label="Chọn kết quả testcase"
                className="flex-wrap justify-start gap-2"
              >
                {displayResults.map((result, idx) => (
                  <ToggleGroupItem
                    key={result.caseId}
                    value={String(idx)}
                    className={cn(
                      "h-auto min-w-0 gap-1.5 rounded-lg px-3 py-1.5 data-[state=on]:ring-2",
                      result.passed
                        ? "bg-green-50 text-green-600 hover:bg-green-100 hover:text-green-600 data-[state=on]:bg-green-100 data-[state=on]:text-green-700 data-[state=on]:ring-green-300 dark:bg-green-500/10 dark:text-green-400 dark:hover:bg-green-500/15 dark:data-[state=on]:bg-green-500/15 dark:data-[state=on]:text-green-300"
                        : "bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-600 data-[state=on]:bg-red-100 data-[state=on]:text-red-700 data-[state=on]:ring-red-300 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15 dark:data-[state=on]:bg-red-500/15 dark:data-[state=on]:text-red-300"
                    )}
                  >
                    Case {idx + 1}
                    {result.passed ? (
                      <CheckCircle className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              {/* Selected result details */}
              {displayResults[selectedCase] && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Input
                    </Label>
                    <div className="mt-1 p-3 bg-muted/50 rounded-lg font-mono text-sm text-foreground">
                      {displayResults[selectedCase].input}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Output
                      </Label>
                      <div className={cn(
                        "mt-1 p-3 rounded-lg font-mono text-sm",
                        displayResults[selectedCase].passed
                          ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300"
                          : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
                      )}>
                        {displayResults[selectedCase].output}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Expected
                      </Label>
                      <div className="mt-1 p-3 bg-muted/50 rounded-lg font-mono text-sm text-foreground">
                        {displayResults[selectedCase].expected}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </TabsContent>

        {/* Solution Toggle Button */}
        {exercise.solution && (
          <div className="border-t border-border shrink-0">
            <Button
              type="button"
              variant="ghost"
              onClick={onToggleSolution}
              className="h-auto w-full justify-between rounded-none px-4 py-3 text-sm hover:bg-muted/50"
            >
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-green-500" />
                Giải pháp (Solution)
              </div>
              <div className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                {showSolution ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    Ẩn giải pháp
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Xem giải pháp
                  </>
                )}
              </div>
            </Button>
          </div>
        )}
      </Tabs>

      {/* Solution Panel - Slides up from bottom (outside overflow container) */}
      {exercise.solution && (
        <div
          className={cn(
            "absolute bottom-0 left-0 right-0 bg-card rounded-t-2xl shadow-2xl border border-border border-b-0 transition-all duration-300 ease-out z-10",
            showSolution
              ? "translate-y-0 opacity-100"
              : "translate-y-full opacity-0 pointer-events-none"
          )}
        >
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-foreground">Giải pháp mẫu</h4>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onToggleSolution}
                aria-label="Ẩn giải pháp mẫu"
                className="h-6 w-6 rounded text-muted-foreground"
              >
                <EyeOff className="w-4 h-4" />
              </Button>
            </div>
            <div className="bg-gray-900 rounded-lg p-4 overflow-x-auto max-h-[300px] overflow-y-auto scrollbar-dark">
              <pre className="text-sm font-mono text-gray-100">
                {exercise.solution}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function ExerciseLessonContent({
  exercise,
  onRun,
  onSubmit,
}: ExerciseLessonContentProps) {
  const [code, setCode] = useState(exercise.starterCode);
  const [selectedLanguage, setSelectedLanguage] = useState(exercise.supportedLanguages[0]?.id || "go");
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const [showSolution, setShowSolution] = useState(false);

  const handleRun = useCallback(async () => {
    if (!onRun) {
      // Demo mode - simulate results
      setIsRunning(true);
      await new Promise(r => setTimeout(r, 1000));

      const demoResults: TestResult[] = exercise.testCases.map((tc, idx) => ({
        caseId: tc.id,
        passed: Math.random() > 0.3,
        input: tc.input,
        output: tc.expectedOutput,
        expected: tc.expectedOutput,
        runtime: Math.floor(Math.random() * 50) + 5,
      }));

      setTestResults(demoResults);
      setIsRunning(false);
      return;
    }

    setIsRunning(true);
    try {
      const results = await onRun(code, selectedLanguage);
      setTestResults(results);
    } catch (error) {
      console.error("Run failed:", error);
    } finally {
      setIsRunning(false);
    }
  }, [code, selectedLanguage, onRun, exercise.testCases]);

  const handleSubmit = useCallback(async () => {
    if (!onSubmit) {
      // Demo mode - simulate submit
      setIsSubmitting(true);
      await new Promise(r => setTimeout(r, 1500));

      const allPassed = Math.random() > 0.5;
      const demoResults: TestResult[] = exercise.testCases.map((tc, idx) => ({
        caseId: tc.id,
        passed: allPassed || idx > 0,
        input: tc.input,
        output: allPassed ? tc.expectedOutput : "wrong",
        expected: tc.expectedOutput,
        runtime: Math.floor(Math.random() * 50) + 5,
      }));

      setSubmitResult({
        status: allPassed ? "accepted" : "wrong_answer",
        runtime: Math.floor(Math.random() * 100) + 10,
        testResults: demoResults,
      });
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSubmit(code, selectedLanguage);
      setSubmitResult(result);
    } catch (error) {
      console.error("Submit failed:", error);
    } finally {
      setIsSubmitting(false);
    }
  }, [code, selectedLanguage, onSubmit, exercise.testCases]);

  return (
    <div className="flex-1 flex gap-5 p-5 overflow-hidden">
      {/* Left: Problem Description */}
      <div className="w-[380px] bg-card rounded-2xl shadow-sm overflow-hidden shrink-0 flex flex-col">
        <ProblemPanel exercise={exercise} />
      </div>

      {/* Middle: Code Editor */}
      <CodeEditorPanel
        exercise={exercise}
        code={code}
        onCodeChange={setCode}
        selectedLanguage={selectedLanguage}
        onLanguageChange={setSelectedLanguage}
        onRun={handleRun}
        onSubmit={handleSubmit}
        isRunning={isRunning}
        isSubmitting={isSubmitting}
        testResults={testResults}
        submitResult={submitResult}
        showSolution={showSolution}
        onToggleSolution={() => setShowSolution(!showSolution)}
      />
    </div>
  );
}

