"use client";
import { useEffect, useRef, useState } from "react";
import { Shapes } from "lucide-react";
import { SlideSheet } from "./slide-sheet";
import type { TeachingSlide } from "@/lib/open-design/project";

const DESIGN_WIDTH = 960;

/** Thumbnail thật của slide: vẽ slide ở 960px rồi thu nhỏ theo bề rộng khung, nên chữ và bố cục khớp bản chính. */
export function SlideThumbnail({
  slide,
  index,
  total,
}: {
  slide: TeachingSlide;
  index: number;
  total: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.15);
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setScale(el.clientWidth / DESIGN_WIDTH);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Slide HTML/SVG nội tuyến: thumbnail là ảnh giữ chỗ tĩnh, không dựng thêm một iframe 1280×720 cho mỗi thumbnail.
  if (slide.layout === "visual")
    return (
      <div
        className="od-slide-thumb grid place-items-center bg-muted text-muted-foreground"
        aria-hidden
      >
        <Shapes className="h-5 w-5" />
      </div>
    );
  return (
    <div ref={hostRef} className="od-slide-thumb" aria-hidden>
      <div className="od-slide-thumb-inner" style={{ transform: `scale(${scale})` }}>
        <SlideSheet slide={slide} index={index} total={total} compact />
      </div>
    </div>
  );
}
