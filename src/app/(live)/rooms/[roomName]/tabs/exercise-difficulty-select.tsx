"use client";

import type { CSSProperties } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Difficulty = "easy" | "medium" | "hard";

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Dễ" },
  { value: "medium", label: "Trung bình" },
  { value: "hard", label: "Khó" },
];

/** Ô chọn độ khó dùng chung cho form tạo bài code / trắc nghiệm / tự luận trong phòng live (giao diện tối). */
export function DifficultySelect({
  value,
  onChange,
  style,
}: {
  value: string;
  onChange: (value: Difficulty) => void;
  style?: CSSProperties;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as Difficulty)}>
      <SelectTrigger aria-label="Độ khó" className="h-auto focus-visible:ring-0 focus-visible:ring-offset-0" style={style}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="dark">
        {DIFFICULTY_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
