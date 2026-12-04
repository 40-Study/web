"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Shapes } from "lucide-react";
import { SlideSheet } from "./slide-sheet";
import { visualSvgDataUri } from "@/lib/open-design/visual-html";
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
  // Slide HTML/SVG nội tuyến: thumbnail là ảnh SVG tĩnh (không script, không iframe 1280×720 cho mỗi thumbnail);
  // không tách được SVG an toàn thì hiện khung giữ chỗ có tên slide.
  if (slide.layout === "visual") return <VisualThumbnail slide={slide} />;
  return (
    <div ref={hostRef} className="od-slide-thumb" aria-hidden>
      <div className="od-slide-thumb-inner" style={{ transform: `scale(${scale})` }}>
        <SlideSheet slide={slide} index={index} total={total} compact />
      </div>
    </div>
  );
}

function VisualThumbnail({ slide }: { slide: TeachingSlide }) {
  const src = useMemo(() => visualSvgDataUri(slide.visual_html), [slide.visual_html]);
  const [broken, setBroken] = useState(false);
  if (src && !broken)
    return (
      <div className="od-slide-thumb bg-white" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- data URI SVG, không cần tối ưu ảnh */}
        <img
          src={src}
          alt=""
          draggable={false}
          className="h-full w-full object-contain"
          onError={() => setBroken(true)}
        />
      </div>
    );
  return (
    <div
      className="od-slide-thumb flex flex-col items-center justify-center gap-1 bg-muted px-2 text-center text-muted-foreground"
      aria-hidden
    >
      <Shapes className="h-4 w-4 shrink-0" />
      <span className="line-clamp-2 text-[9px] leading-tight">{slide.title || "Slide hình minh hoạ"}</span>
    </div>
  );
}
