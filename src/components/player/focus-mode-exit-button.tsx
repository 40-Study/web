"use client";

import { Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Nút nổi khi đang ở chế độ tập trung (header đã ẩn) — đường thoát luôn nhìn thấy, kèm gợi ý phím. */
export function FocusModeExitButton({ onExit }: { onExit: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onExit}
      aria-label="Thoát chế độ tập trung (phím T hoặc Esc)"
      className="fixed right-3 top-3 z-30 h-auto gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs text-foreground/85 shadow-sm backdrop-blur hover:bg-white dark:border-gray-700 dark:bg-gray-900/90 dark:text-gray-200 dark:hover:bg-gray-900"
    >
      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
      Đang tập trung · Thoát
    </Button>
  );
}
