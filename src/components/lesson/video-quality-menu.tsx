"use client";

/**
 * Menu chất lượng video (G15). Danh sách là các mức THẬT của manifest HLS (`hls.levels`), chọn thì
 * đổi `hls.currentLevel`; "Tự động" = `AUTO_LEVEL` (-1, ABR). Nút hiện mức ĐANG phát để người học
 * biết ABR đang cho xem nét tới đâu ("Tự động · 480p").
 */

import { Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { AUTO_LEVEL, type HlsQualityLevel } from "@/hooks/use-hls-source";

interface VideoQualityMenuProps {
  levels: HlsQualityLevel[];
  selectedLevel: number;
  activeLevel: number | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (index: number) => void;
}

export function VideoQualityMenu({ levels, selectedLevel, activeLevel, open, onToggle, onSelect }: VideoQualityMenuProps) {
  // Một mức (hoặc không có) thì không có gì để chọn.
  if (levels.length < 2) return null;

  const activeLabel = levels.find((l) => l.index === activeLevel)?.label;
  const isAuto = selectedLevel === AUTO_LEVEL;
  const buttonLabel = isAuto ? (activeLabel ? `Tự động · ${activeLabel}` : "Tự động") : activeLabel;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 rounded p-1.5 hover:bg-white/20"
        aria-label={`Chất lượng video${buttonLabel ? `: ${buttonLabel}` : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Settings className="h-5 w-5" aria-hidden="true" />
        {activeLabel && (
          <span className="hidden text-xs tabular-nums sm:inline" data-testid="quality-active-label">
            {activeLabel}
          </span>
        )}
      </button>
      {open && (
        <div role="menu" className="absolute bottom-full right-0 mb-2 min-w-[150px] rounded-lg bg-black/90 py-2">
          <button
            type="button"
            role="menuitemradio"
            aria-checked={isAuto}
            onClick={() => onSelect(AUTO_LEVEL)}
            className={cn("w-full px-4 py-1.5 text-left text-sm hover:bg-white/10", isAuto && "text-primary-400")}
          >
            Tự động{isAuto && activeLabel ? ` (${activeLabel})` : ""}
          </button>
          {levels.map((level) => (
            <button
              key={level.index}
              type="button"
              role="menuitemradio"
              aria-checked={selectedLevel === level.index}
              onClick={() => onSelect(level.index)}
              className={cn(
                "w-full px-4 py-1.5 text-left text-sm hover:bg-white/10",
                selectedLevel === level.index && "text-primary-400"
              )}
            >
              {level.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
