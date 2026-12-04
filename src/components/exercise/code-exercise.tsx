"use client";

import { useState } from "react";
import { Play, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CodeExerciseProblemPanel } from "./code-exercise-problem-panel";

export interface CodeExerciseProps {
  exercise: {
    id: string;
    title: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    problemId: string;
    description: string;
    examples: Array<{ input: string; output: string; explanation?: string }>;
    constraints: string[];
    starterCode: Record<string, string>;
    testCases: Array<{ id: string; input: string; expected: string }>;
    supportedLanguages: string[];
  };
  onSubmit: (code: string, language: string) => void;
  onRun: (code: string, language: string) => void;
}

/** Language display labels shown in the selector dropdown */
const LANGUAGE_LABELS: Record<string, string> = {
  go: "Go (1.21)",
  javascript: "JavaScript (Node 20)",
  typescript: "TypeScript (5.x)",
  python: "Python (3.12)",
  java: "Java (21)",
  cpp: "C++ (17)",
};

/**
 * Full-screen split-panel coding exercise component.
 * Left: scrollable problem description. Right: code editor + test cases.
 */
export function CodeExercise({ exercise, onSubmit, onRun }: CodeExerciseProps) {
  const firstLang = exercise.supportedLanguages[0] ?? "go";
  const [selectedLanguage, setSelectedLanguage] = useState(firstLang);
  const [code, setCode] = useState(exercise.starterCode[firstLang] ?? "");
  const [activeTestCase, setActiveTestCase] = useState(0);

  function handleLanguageChange(lang: string) {
    setSelectedLanguage(lang);
    setCode(exercise.starterCode[lang] ?? "");
  }

  return (
    <div className="flex h-screen bg-muted overflow-hidden">
      {/* ── Left panel: problem description ── */}
      <div className="w-[45%] min-w-[320px] bg-card border-r border-border flex flex-col">
        <CodeExerciseProblemPanel
          problemId={exercise.problemId}
          title={exercise.title}
          difficulty={exercise.difficulty}
          description={exercise.description}
          examples={exercise.examples}
          constraints={exercise.constraints}
        />
      </div>

      {/* ── Divider ── */}
      <div className="w-1 bg-muted-foreground/20 flex items-center justify-center cursor-col-resize hover:bg-primary-400 transition-colors">
        <div className="flex flex-col gap-1">
          <span className="w-1 h-1 rounded-full bg-muted-foreground" />
          <span className="w-1 h-1 rounded-full bg-muted-foreground" />
          <span className="w-1 h-1 rounded-full bg-muted-foreground" />
        </div>
      </div>

      {/* ── Right panel: editor + test cases ── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center gap-3 px-4 py-2.5 bg-card border-b border-border">
          {/* Language selector */}
          <Select value={selectedLanguage} onValueChange={handleLanguageChange}>
            <SelectTrigger aria-label="Ngôn ngữ" className="h-9 w-auto min-w-[160px] justify-start gap-2 font-medium">
              <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" aria-hidden="true" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {exercise.supportedLanguages.map((lang) => (
                <SelectItem key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang] ?? lang}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex-1" />

          {/* Run button */}
          <Button variant="outline" size="sm" onClick={() => onRun(code, selectedLanguage)}>
            <Play className="mr-1.5 h-3.5 w-3.5" />
            Chạy thử
          </Button>

          {/* Submit button */}
          <Button size="sm" onClick={() => onSubmit(code, selectedLanguage)}>
            <Send className="mr-1.5 h-3.5 w-3.5" />
            Nộp bài
          </Button>
        </div>

        {/* Code editor */}
        <div className="flex-1 bg-gray-900 overflow-hidden flex">
          {/* Line numbers */}
          <div className="select-none pt-4 px-3 text-right text-gray-600 text-sm font-mono leading-6 min-w-[3rem] bg-gray-900">
            {code.split("\n").map((_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          {/* Textarea */}
          <div className="min-w-0 flex-1 [&>div]:h-full">
            <Textarea
              aria-label="Mã nguồn"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="h-full rounded-none border-0 bg-transparent p-4 pl-2 font-mono text-sm leading-6 text-gray-100 caret-white hover:border-0 focus-visible:ring-0 focus-visible:ring-offset-0 sm:text-sm"
            />
          </div>
        </div>

        {/* ── Test cases panel ── */}
        <div className="h-48 bg-card border-t border-border flex flex-col">
          {/* Section header */}
          <div className="px-4 pt-2 pb-0 flex items-center gap-1 text-xs font-bold text-muted-foreground tracking-widest uppercase">
            Testcases
          </div>
          <Tabs
            value={String(activeTestCase)}
            onValueChange={(v) => setActiveTestCase(Number(v))}
            className="flex min-h-0 flex-1 flex-col"
          >
            {/* Case tabs */}
            <TabsList className="mx-4 mt-2 h-auto w-auto justify-start gap-1 self-start bg-transparent p-0">
              {exercise.testCases.map((tc, idx) => (
                <TabsTrigger
                  key={tc.id}
                  value={String(idx)}
                  className="rounded px-3 py-1 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none"
                >
                  Case {idx + 1}
                </TabsTrigger>
              ))}
            </TabsList>
            {/* Case details */}
            {exercise.testCases.map((tc, idx) => (
              <TabsContent
                key={tc.id}
                value={String(idx)}
                className="mt-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm"
              >
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">
                    Input
                  </p>
                  <div className="bg-muted/50 rounded border border-border px-3 py-2 font-mono text-foreground">
                    {tc.input}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">
                    Expected
                  </p>
                  <div className="bg-muted/50 rounded border border-border px-3 py-2 font-mono text-foreground">
                    {tc.expected}
                  </div>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </div>
      </div>
    </div>
  );
}
