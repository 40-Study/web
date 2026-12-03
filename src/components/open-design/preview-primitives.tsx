import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Màu nhấn theo phong cách đang chọn (--tool-accent do khung xem trước đặt). */
export const ACCENT_FILL = "bg-[hsl(var(--tool-accent))] text-[hsl(var(--tool-accent-foreground))]";
export const ACCENT_TEXT = "text-[hsl(var(--tool-accent))]";

/** Khối tiêu đề đầu bản xem trước (trắc nghiệm, dàn ý, bài đọc, bài tập). */
export function PreviewHero({
  eyebrow,
  title,
  aside,
  children,
}: {
  eyebrow: string;
  title: string;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="rounded-card border bg-gradient-to-br from-[hsl(var(--tool-accent)/0.09)] to-card p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <p className={cn("text-xs font-semibold uppercase tracking-wider", ACCENT_TEXT)}>
          {eyebrow}
        </p>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      <h2 className="mt-1.5 text-xl font-bold leading-snug sm:text-2xl">{title}</h2>
      {children}
    </header>
  );
}

/** Lớp của thẻ nội dung trong bản xem trước: nền card, viền và đổ bóng như các thẻ khác của ứng dụng. */
export const PREVIEW_CARD = "rounded-card border bg-card p-4 shadow-card sm:p-5";

export function NumberBadge({ n }: { n: number }) {
  return (
    <span
      className={cn(
        "grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm font-bold tabular-nums",
        ACCENT_FILL
      )}
    >
      {n}
    </span>
  );
}

const LEVELS: Record<string, { label: string; className: string }> = {
  easy: {
    label: "Dễ",
    className: "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300",
  },
  medium: {
    label: "Trung bình",
    className: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  hard: {
    label: "Khó",
    className: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  },
};
export const LEVEL_KEYS = Object.keys(LEVELS);

export function LevelBadge({ level, count }: { level: string; count?: number }) {
  const meta = LEVELS[level];
  if (!meta) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        meta.className
      )}
    >
      {meta.label}
      {count !== undefined && ` ${count}`}
    </span>
  );
}

export function MetaChip({
  className,
  title,
  children,
}: {
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5 text-xs text-muted-foreground",
        className
      )}
    >
      {children}
    </span>
  );
}
