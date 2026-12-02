"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Dải cuộn ngang (thanh tab ở màn hẹp) có gợi ý còn nội dung: mép trái/phải mờ dần khi còn phần bị che. Chỉ hiện mép
 * nào còn nội dung để cuộn, nên thanh vừa màn hình thì không có gì thêm. Thanh cuộn ẩn đi, gợi ý thay vào đó.
 */
export function ScrollFadeStrip({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = { start: el.scrollLeft > 1, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 };
    // Giữ nguyên state khi không đổi để cuộn/đổi cỡ không kéo theo render thừa.
    setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    // Số trên tab đổi (nội dung rộng ra) cũng đổi việc còn phần bị che hay không.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [update]);

  const fade = "pointer-events-none absolute inset-y-0 z-10 w-10 from-background to-transparent";
  return (
    <div className={cn("relative", className)}>
      <div ref={ref} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      {edges.start && <div aria-hidden="true" data-fade="start" className={cn(fade, "left-0 bg-gradient-to-r")} />}
      {edges.end && <div aria-hidden="true" data-fade="end" className={cn(fade, "right-0 bg-gradient-to-l")} />}
    </div>
  );
}
