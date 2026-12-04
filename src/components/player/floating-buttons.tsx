"use client";

import { useState } from "react";
import { Code2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FloatingSandbox } from "./floating-sandbox";

interface FloatingButtonsProps {
  className?: string;
  /**
   * Cho phép trang cha tự xử lý nút Sandbox (vd. trang lesson mở
   * CodeEditorModal riêng). Không truyền -> dùng FloatingSandbox nội bộ.
   */
  onSandboxOpen?: () => void;
}

/** 6-dot grid icon (3x2) */
function GridDotsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
      <circle cx="6" cy="9" r="2" />
      <circle cx="12" cy="9" r="2" />
      <circle cx="18" cy="9" r="2" />
      <circle cx="6" cy="15" r="2" />
      <circle cx="12" cy="15" r="2" />
      <circle cx="18" cy="15" r="2" />
    </svg>
  );
}

/**
 * Fixed floating action buttons: Sandbox + menu grid (bottom-right).
 * Mục "AI Assistant" đã bỏ (H8/QA 260927 — sản phẩm 40Study không làm AI).
 */
export function FloatingButtons({
  className,
  onSandboxOpen,
}: FloatingButtonsProps) {
  const [isSandboxOpen, setSandboxOpen] = useState(false);
  const [isMenuOpen, setMenuOpen] = useState(false);

  return (
    <>
      {/* Floating Sandbox */}
      <FloatingSandbox
        isOpen={isSandboxOpen}
        onClose={() => setSandboxOpen(false)}
      />

      {/* Expandable action buttons */}
      {isMenuOpen && (
        <div className={cn("fixed bottom-20 right-6 z-30 flex flex-col gap-2", className)}>
          {/* Sandbox button - blue background */}
          <Button
            type="button"
            onClick={() => {
              // Trang cha có handler riêng thì nhường; không thì mở sandbox nội bộ
              if (onSandboxOpen) onSandboxOpen();
              else setSandboxOpen(true);
              setMenuOpen(false);
            }}
            className="h-auto justify-start gap-3 rounded-2xl py-3 pl-4 pr-5 font-normal shadow-lg hover:shadow-xl hover:scale-[1.02]"
            aria-label="Mở Sandbox"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20">
              <Code2 className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold leading-tight">Sandbox</p>
              <p className="text-xs leading-tight text-white/70">Thực hành code</p>
            </div>
          </Button>
        </div>
      )}

      {/* Grid menu toggle button - 6 dots */}
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => setMenuOpen((prev) => !prev)}
        className={cn(
          "fixed bottom-6 right-6 z-30 h-14 w-14 rounded-full shadow-lg hover:scale-105",
          isMenuOpen
            ? "border-transparent bg-gray-800 text-white rotate-90 hover:bg-gray-800"
            : "bg-card text-primary-600 dark:text-primary-400"
        )}
        aria-label="Menu công cụ"
      >
        {isMenuOpen ? <X className="h-5 w-5" /> : <GridDotsIcon className="h-6 w-6" />}
      </Button>
    </>
  );
}
