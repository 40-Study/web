import { BookOpenText, Code2, ListChecks, ListTree, Presentation } from "lucide-react";
import type { OutputKind } from "@/lib/open-design/project";

const ICONS = {
  slides: Presentation,
  quiz: ListChecks,
  outline: ListTree,
  reading: BookOpenText,
  exercise: Code2,
} satisfies Record<OutputKind, unknown>;

/** Biểu tượng của một loại học liệu, dùng chung cho nút chọn loại, thẻ kết quả và thẻ lưu. */
export function KindIcon({ kind, className }: { kind: OutputKind; className?: string }) {
  const Icon = ICONS[kind];
  return <Icon className={className} />;
}
