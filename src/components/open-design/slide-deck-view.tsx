"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Maximize2, StickyNote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { SlideTheme, TeachingArtifact } from "@/lib/open-design/project";
import { SlideSheet } from "./slide-sheet";
import { SlideThumbnail } from "./slide-thumbnail";

type Deck = Extract<TeachingArtifact, { kind: "slides" }>;

// Slide luôn vừa khung hình: bị giới hạn theo cả bề rộng lẫn chiều cao còn lại của màn hình.
const FIT_PANE = "min(100%, max(18rem, calc((100dvh - 24rem) * 16 / 9)))";
const FIT_PRESENT = "min(100%, max(18rem, calc((100dvh - 11rem) * 16 / 9)))";

function onArrowKeys(
  event: React.KeyboardEvent,
  index: number,
  total: number,
  go: (n: number) => void
) {
  // Đang gõ trong ô sửa trên slide thì phím mũi tên thuộc về con trỏ, không đổi slide.
  if ((event.target as HTMLElement).closest("[contenteditable], input, textarea, select")) return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    event.stopPropagation();
    go(Math.min(total - 1, index + 1));
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    go(Math.max(0, index - 1));
  }
}

/** Xem và (khi tab "Chỉnh sửa") sửa trực tiếp từng slide: slide lớn, dải thumbnail, ghi chú giảng viên, trình chiếu. */
export function SlideDeckView({
  deck,
  theme,
  slideIndex,
  onSlideIndex,
  editable,
  onPatch,
}: {
  deck: Deck;
  theme: SlideTheme;
  slideIndex: number;
  onSlideIndex: (n: number) => void;
  /** Có giá trị khi cho sửa chữ trực tiếp trên slide. */
  editable: boolean;
  onPatch: (patch: Partial<Deck["slides"][number]>) => void;
}) {
  const [presenting, setPresenting] = useState(false);
  const total = deck.slides.length;
  const index = Math.min(slideIndex, total - 1);
  const slide = deck.slides[index];
  return (
    <div
      className="flex min-h-full flex-col gap-3 p-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:p-5"
      tabIndex={0}
      aria-label="Trình xem slide"
      onKeyDown={(event) => onArrowKeys(event, index, total, onSlideIndex)}
    >
      <div className="mx-auto w-full" style={{ maxWidth: FIT_PANE }}>
        <SlideSheet
          key={index}
          slide={slide}
          index={index}
          total={total}
          onChange={editable ? onPatch : undefined}
        />
      </div>
      <nav
        aria-label="Danh sách slide"
        className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-2 pt-1"
      >
        {deck.slides.map((item, i) => (
          <div
            key={i}
            className={cn(
              "relative w-28 shrink-0 rounded-lg p-0.5 transition-shadow sm:w-32",
              index === i
                ? "ring-2 ring-primary"
                : "opacity-80 ring-1 ring-border hover:opacity-100 hover:ring-input"
            )}
          >
            <SlideThumbnail slide={item} index={i} total={total} />
            <Badge
              className={cn(
                "pointer-events-none absolute left-1.5 top-1.5 grid h-5 min-w-5 place-items-center rounded-md px-1 py-0 font-semibold tabular-nums",
                index === i ? "bg-primary text-primary-foreground" : "bg-background/90 text-foreground shadow-xs"
              )}
              aria-hidden
            >
              {i + 1}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              aria-label={`Chọn slide ${i + 1}`}
              aria-current={index === i ? "true" : undefined}
              title={`${i + 1}. ${item.title}`}
              onClick={() => onSlideIndex(i)}
              className="absolute inset-0 h-auto w-full rounded-lg p-0 hover:bg-transparent focus-visible:ring-primary focus-visible:ring-offset-1 active:scale-100"
            />
          </div>
        ))}
      </nav>
      <details className="group rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <StickyNote className="h-4 w-4 text-muted-foreground" />
          Ghi chú giảng viên
          <ChevronDown className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <p className="whitespace-pre-wrap border-t px-4 py-3 text-sm leading-relaxed text-muted-foreground">
          {slide.notes || "Chưa có ghi chú cho slide này."}
        </p>
      </details>
      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-auto flex items-center justify-between gap-3 border-t bg-card px-4 py-2 sm:-mx-5 sm:-mb-5 sm:px-5">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label="Slide trước"
            disabled={index === 0}
            onClick={() => onSlideIndex(index - 1)}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-16 text-center text-sm tabular-nums text-muted-foreground">
            {index + 1} / {total}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label="Slide tiếp"
            disabled={index === total - 1}
            onClick={() => onSlideIndex(index + 1)}
          >
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
        <Button variant="outline" size="sm" onClick={() => setPresenting(true)}>
          <Maximize2 className="mr-1.5 h-4 w-4" />
          Trình chiếu
        </Button>
      </div>
      <Dialog open={presenting} onOpenChange={setPresenting}>
        <DialogContent className="teaching-tools w-[95vw] max-w-[1400px] bg-background p-4">
          <DialogTitle>Trình chiếu</DialogTitle>
          <div
            data-slide-theme={theme}
            tabIndex={0}
            className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onKeyDown={(event) => onArrowKeys(event, index, total, onSlideIndex)}
          >
            <div className="mx-auto w-full" style={{ maxWidth: FIT_PRESENT }}>
              <SlideSheet slide={slide} index={index} total={total} />
            </div>
            <div className="mt-3 flex items-center justify-center gap-3">
              <Button
                variant="outline"
                disabled={index === 0}
                onClick={() => onSlideIndex(index - 1)}
              >
                Trước
              </Button>
              <span className="text-sm tabular-nums text-muted-foreground">
                {index + 1}/{total}
              </span>
              <Button disabled={index === total - 1} onClick={() => onSlideIndex(index + 1)}>
                Tiếp
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
