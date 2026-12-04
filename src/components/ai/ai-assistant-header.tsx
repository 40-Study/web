import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/** Hàng đầu của một lượt trả lời AI: avatar nhỏ và tên trợ lý. Dùng chung cho chat toàn cục, /ai-chat và Studio. */
export function AiAssistantHeader({ name, className }: { name: string; className?: string }) {
  return (
    <div className={cn("mb-1.5 flex items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"
      >
        <Sparkles className="h-3.5 w-3.5" />
      </span>
      <span className="text-[13px] font-medium text-foreground">{name}</span>
    </div>
  );
}
