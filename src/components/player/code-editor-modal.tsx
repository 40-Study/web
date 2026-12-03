"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { X, Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// Lazy-load the full IDE to avoid Monaco bundle hitting SSR
const CodeEditor = dynamic(
  () => import("@/components/code-workspace/code-playground").then(m=>m.CodePlayground),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-gray-900 text-gray-400 text-sm">
        Đang tải trình soạn thảo...
      </div>
    ),
  }
);

interface CodeEditorModalProps {
  onClose: () => void;
}

/**
 * Hộp thoại bọc trình soạn code đầy đủ (IDE), phóng to/thu nhỏ được.
 * Dialog (Radix) lo Esc, bấm nền để đóng, khoá cuộn trang và bẫy focus.
 */
export function CodeEditorModal({ onClose }: CodeEditorModalProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Khối trong của DialogContent mặc định p-6: bỏ đệm để thanh tiêu đề và trình soạn tràn hết khung. */}
      <DialogContent
        showCloseButton={false}
        className={cn(
          "flex flex-col overflow-hidden bg-background text-foreground [&>div]:p-0",
          isExpanded
            ? "fixed inset-0 m-0 h-full max-w-none rounded-none"
            : "h-[80vh] max-w-5xl rounded-xl"
        )}
      >
        {/* Title bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-gray-800 border-b border-gray-700 shrink-0">
          <div className="flex items-center gap-2">
            {/* Traffic-light dots */}
            <span className="w-3 h-3 rounded-full bg-red-500" />
            <span className="w-3 h-3 rounded-full bg-yellow-400" />
            <span className="w-3 h-3 rounded-full bg-green-500" />
            <DialogTitle className="ml-3 text-sm font-medium text-gray-300 dark:text-gray-300">
              Luyện code · Judge0
            </DialogTitle>
          </div>

          <div className="flex items-center gap-1">
            {/* Expand / collapse */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsExpanded((v) => !v)}
              className="h-7 w-7 rounded text-gray-400 hover:bg-gray-700 hover:text-white"
              aria-label={isExpanded ? "Thu nhỏ" : "Phóng to"}
            >
              {isExpanded
                ? <Minimize2 className="w-4 h-4" />
                : <Maximize2 className="w-4 h-4" />
              }
            </Button>

            {/* Close */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7 rounded text-gray-400 hover:bg-gray-700 hover:text-white"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Editor content — fills remaining space */}
        <div className="flex-1 overflow-hidden">
          <CodeEditor />
        </div>
      </DialogContent>
    </Dialog>
  );
}
