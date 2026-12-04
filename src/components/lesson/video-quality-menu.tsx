"use client";

/**
 * Menu chất lượng video (G15). Danh sách là các mức THẬT của manifest HLS (`hls.levels`), chọn thì
 * đổi `hls.currentLevel`; "Tự động" = `AUTO_LEVEL` (-1, ABR). Nút hiện mức ĐANG phát để người học
 * biết ABR đang cho xem nét tới đâu ("Tự động · 480p").
 */

import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AUTO_LEVEL, type HlsQualityLevel } from "@/hooks/use-hls-source";
import { VideoControlMenu } from "./video-control-menu";

interface VideoQualityMenuProps {
  levels: HlsQualityLevel[];
  selectedLevel: number;
  activeLevel: number | null;
  open: boolean;
  onToggle: () => void;
  onSelect: (index: number) => void;
  /** Khung video để portal danh sách (toàn màn hình). */
  portalContainer?: HTMLElement | null;
}

export function VideoQualityMenu({
  levels,
  selectedLevel,
  activeLevel,
  open,
  onToggle,
  onSelect,
  portalContainer,
}: VideoQualityMenuProps) {
  // Một mức (hoặc không có) thì không có gì để chọn.
  if (levels.length < 2) return null;

  const activeLabel = levels.find((l) => l.index === activeLevel)?.label;
  const isAuto = selectedLevel === AUTO_LEVEL;
  const buttonLabel = isAuto ? (activeLabel ? `Tự động · ${activeLabel}` : "Tự động") : activeLabel;

  return (
    <VideoControlMenu
      open={open}
      // Menu điều khiển bằng onToggle của cha: chỉ gọi khi trạng thái mở thật sự đổi.
      onOpenChange={(next) => next !== open && onToggle()}
      container={portalContainer}
      minWidthClassName="min-w-[150px]"
      value={String(selectedLevel)}
      onValueChange={(v) => onSelect(Number(v))}
      items={[
        { value: String(AUTO_LEVEL), label: `Tự động${isAuto && activeLabel ? ` (${activeLabel})` : ""}` },
        ...levels.map((level) => ({ value: String(level.index), label: level.label })),
      ]}
      trigger={
        <Button
          type="button"
          variant="ghost"
          className="h-auto gap-1 rounded p-1.5 text-white hover:bg-white/20 hover:text-white"
          aria-label={`Chất lượng video${buttonLabel ? `: ${buttonLabel}` : ""}`}
        >
          <Settings className="h-5 w-5" aria-hidden="true" />
          {activeLabel && (
            <span className="hidden text-xs tabular-nums sm:inline" data-testid="quality-active-label">
              {activeLabel}
            </span>
          )}
        </Button>
      }
    />
  );
}
