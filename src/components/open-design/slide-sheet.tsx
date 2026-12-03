"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { SlideText } from "./slide-text";
import { cn } from "@/lib/utils";
import type { TeachingSlide } from "@/lib/open-design/project";
import "./slide-sheet.css";

const FORBIDDEN_VISUAL_RE =
  /(<\s*(script|iframe|object|embed|applet|form|link|meta|base)\b|\bon[a-z]+\s*=|javascript\s*:|vbscript\s*:|https?:\/\/)/i;

function buildVisualSrcDoc(html: string): string {
  const safe = FORBIDDEN_VISUAL_RE.test(html) ? "" : html;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;"><style>*,*::before,*::after{box-sizing:border-box}html,body{margin:0;padding:0;width:1280px;height:720px;overflow:hidden;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#ffffff;color:#0f172a;-webkit-font-smoothing:antialiased}</style></head><body>${safe}</body></html>`;
}

/**
 * Khung render mã HTML/CSS/SVG nội tuyến 1280×720 do AI viết (sandbox="" tuyệt đối không chạy JS).
 * Tự co giãn đúng tỷ lệ 16:9 ở cả xem trước chính, thumbnail rail và trình chiếu toàn màn hình.
 */
function VisualSlideFrame({ html, title }: { html: string; title: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const srcDoc = useMemo(() => buildVisualSrcDoc(html), [html]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / 1280);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={hostRef} className="od-slide-visual-frame">
      <iframe
        title={`Nội dung trực quan: ${title}`}
        sandbox=""
        srcDoc={srcDoc}
        tabIndex={-1}
        style={{
          width: 1280,
          height: 720,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          border: 0,
          pointerEvents: "none",
          display: "block",
        }}
      />
    </div>
  );
}

/** Slide mục lục do AI soạn: thẻ có nhãn là số thứ tự (01, 02, ...) thì hiện như danh sách đánh số. */
function isAgenda(items: NonNullable<TeachingSlide["items"]>) {
  return items.length >= 2 && items.every((item) => /^\d{1,2}$/.test(item.label) && item.title);
}

/** Slide nhiều chữ thì thu nhỏ cỡ chữ để không tràn khung 16:9. */
function slideDensity(slide: TeachingSlide): "normal" | "dense" {
  const chars =
    slide.bullets.join("").length +
    (slide.items ?? []).reduce((n, item) => n + item.title.length + item.text.length, 0);
  return chars > 300 || slide.bullets.length > 4 ? "dense" : "normal";
}

/**
 * Một slide 16:9 (container query `cqw`) hỗ trợ đầy đủ các họ bố cục kiểu FileZ:
 * cover, section, statement, cards, kpi, split, content (+ khối code), visual (mã HTML/CSS/SVG nội tuyến), summary.
 */
export function SlideSheet({
  slide,
  index,
  total,
  compact = false,
  onChange,
}: {
  slide: TeachingSlide;
  index: number;
  total: number;
  compact?: boolean;
  onChange?: (patch: Partial<TeachingSlide>) => void;
}) {
  const hasSafeVisual =
    slide.layout === "visual" &&
    Boolean(slide.visual_html?.trim()) &&
    !FORBIDDEN_VISUAL_RE.test(slide.visual_html ?? "");

  if (hasSafeVisual) {
    return (
      <article
        data-layout={slide.layout}
        className={cn(
          "slide-sheet od-slide od-slide--visual relative w-full",
          compact && "pointer-events-none"
        )}
        aria-label={`Slide ${index + 1}: ${slide.title}`}
      >
        <VisualSlideFrame html={slide.visual_html!} title={slide.title} />
      </article>
    );
  }

  const field = (key: "title" | "subtitle" | "highlight", label: string, maxLength: number) => (
    <SlideText
      value={slide[key] ?? ""}
      label={label}
      maxLength={maxLength}
      onChange={onChange ? (value) => onChange({ [key]: value }) : undefined}
    />
  );
  const bulletText = (bullet: string, bulletIdx: number) => (
    <SlideText
      value={bullet}
      label={`Sửa ý chính ${bulletIdx + 1} trên slide`}
      maxLength={240}
      onChange={
        onChange
          ? (value) =>
              onChange({
                bullets: slide.bullets.map((text, i) => (i === bulletIdx ? value : text)),
              })
          : undefined
      }
    />
  );
  const items = slide.items ?? [];
  const half = Math.ceil(slide.bullets.length / 2);

  return (
    <article
      data-layout={slide.layout}
      data-density={slideDensity(slide)}
      className={cn("slide-sheet od-slide relative w-full", compact && "pointer-events-none")}
      aria-label={`Slide ${index + 1}: ${slide.title}`}
    >
      <span className="od-slide-deco" aria-hidden />
      <span className="od-slide-progress" aria-hidden>
        <span style={{ width: `${((index + 1) / Math.max(1, total)) * 100}%` }} />
      </span>
      <div className="slide-inner">
        <div className="od-slide-meta">
          <span>ForteX · bài giảng</span>
          <span>
            {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </span>
        </div>

        {slide.layout === "cover" ? (
          <div className="od-slide-cover">
            <span className="od-slide-kicker">Bài giảng</span>
            <h2 className="slide-title font-heading font-bold">
              {field("title", "Sửa tiêu đề trên slide", 140)}
            </h2>
            {(slide.subtitle || onChange) && (
              <p className="slide-subtitle">{field("subtitle", "Sửa mô tả trên slide", 320)}</p>
            )}
            <span className="od-slide-rule" aria-hidden />
            {(slide.highlight || slide.bullets.length > 0) && (
              <p className="od-slide-cover-note">
                {slide.highlight
                  ? field("highlight", "Sửa ghi nhớ trên slide", 300)
                  : slide.bullets.map((bullet, i) => (
                      <span key={i}>
                        {i > 0 && " · "}
                        {bulletText(bullet, i)}
                      </span>
                    ))}
              </p>
            )}
          </div>
        ) : slide.layout === "section" ? (
          <div className="od-slide-section">
            <span className="od-slide-section-num">
              {slide.highlight ? field("highlight", "Sửa số phần", 300) : String(index + 1).padStart(2, "0")}
            </span>
            <h2 className="slide-title font-heading font-bold">
              {field("title", "Sửa tiêu đề trên slide", 140)}
            </h2>
            {(slide.subtitle || onChange) && (
              <p className="slide-subtitle">{field("subtitle", "Sửa mô tả trên slide", 320)}</p>
            )}
            <span className="od-slide-rule" aria-hidden />
          </div>
        ) : slide.layout === "statement" ? (
          <div className="od-slide-statement">
            <span className="od-slide-quote-mark" aria-hidden>
              “
            </span>
            <h2 className="slide-title font-heading font-bold">
              {field("title", "Sửa phát biểu chính", 140)}
            </h2>
            {(slide.subtitle || onChange) && (
              <p className="slide-subtitle">{field("subtitle", "Sửa giải thích / nguồn", 320)}</p>
            )}
            {slide.highlight && (
              <p className="od-slide-statement-note">
                {field("highlight", "Sửa ghi nhớ trên slide", 300)}
              </p>
            )}
          </div>
        ) : (
          <>
            <header className="od-slide-head">
              <h2 className="slide-title font-heading font-bold">
                {field("title", "Sửa tiêu đề trên slide", 140)}
              </h2>
              {(slide.subtitle || onChange) && (
                <p className="slide-subtitle">{field("subtitle", "Sửa mô tả trên slide", 320)}</p>
              )}
            </header>
            <div className="od-slide-body">
              {slide.layout === "cards" && items.length > 0 && isAgenda(items) ? (
                <ol className="od-slide-agenda" data-count={Math.min(items.length, 6)}>
                  {items.map((item, i) => (
                    <li key={i}>
                      <span className="od-slide-agenda-num">{item.label}</span>
                      <span className="min-w-0">
                        <strong>{item.title}</strong>
                        {item.text && <small>{item.text}</small>}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : slide.layout === "cards" && items.length > 0 ? (
                <div
                  className="od-slide-cards"
                  data-count={items.length}
                  data-cols={items.length <= 2 ? "2" : items.length === 3 ? "3" : items.length === 4 ? "2" : "3"}
                >
                  {items.map((item, i) => (
                    <div key={i} className="od-slide-card">
                      {item.label && <span className="od-slide-card-label">{item.label}</span>}
                      {item.title && <h3 className="od-slide-card-title">{item.title}</h3>}
                      {item.text && <p className="od-slide-card-text">{item.text}</p>}
                    </div>
                  ))}
                </div>
              ) : slide.layout === "kpi" && items.length > 0 ? (
                <div className="od-slide-kpi" data-count={Math.min(items.length, 4)}>
                  {items.map((item, i) => (
                    <div key={i} className="od-slide-kpi-tile">
                      <span className="od-slide-kpi-val">{item.value || item.title}</span>
                      {(item.label || (item.value && item.title)) && (
                        <span className="od-slide-kpi-label">{item.label || item.title}</span>
                      )}
                      {(item.note || item.text) && (
                        <span className="od-slide-kpi-note">{item.note || item.text}</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : slide.layout === "split" ? (
                <div className="od-slide-split">
                  {slide.code ? (
                    <>
                      <div className="od-slide-col">
                        <ul className="od-slide-bullets">
                          {slide.bullets.map((bullet, i) => (
                            <li key={i} className="slide-bullet">
                              {bulletText(bullet, i)}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="od-slide-code">
                        {(slide.code.language || slide.code.caption) && (
                          <div className="od-slide-code-bar">
                            <span>{slide.code.language || "code"}</span>
                            {slide.code.caption && <small>{slide.code.caption}</small>}
                          </div>
                        )}
                        <pre>
                          <code>{slide.code.content}</code>
                        </pre>
                      </div>
                    </>
                  ) : items.length >= 2 ? (
                    items.slice(0, 2).map((item, c) => (
                      <div key={c} className="od-slide-col">
                        {item.label && <span className="od-slide-card-label">{item.label}</span>}
                        {item.title && <h3 className="od-slide-card-title">{item.title}</h3>}
                        {item.text && <p className="slide-bullet">{item.text}</p>}
                      </div>
                    ))
                  ) : (
                    [slide.bullets.slice(0, half), slide.bullets.slice(half)].map((col, c) => (
                      <div key={c} className="od-slide-col">
                        <ul className="od-slide-bullets">
                          {col.map((bullet, i) => (
                            <li key={i} className="slide-bullet">
                              {bulletText(bullet, c * half + i)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  )}
                </div>
              ) : slide.layout === "summary" ? (
                <ul className="od-slide-summary">
                  {slide.bullets.map((bullet, i) => (
                    <li key={i} className="slide-bullet">
                      <span className="od-slide-check" aria-hidden>
                        ✓
                      </span>
                      <span>{bulletText(bullet, i)}</span>
                    </li>
                  ))}
                </ul>
              ) : slide.code ? (
                <div className="od-slide-split">
                  <ol className="od-slide-list">
                    {slide.bullets.map((bullet, i) => (
                      <li key={i} className="slide-bullet">
                        <span className="od-slide-num" aria-hidden>
                          {i + 1}
                        </span>
                        <span>{bulletText(bullet, i)}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="od-slide-code">
                    {(slide.code.language || slide.code.caption) && (
                      <div className="od-slide-code-bar">
                        <span>{slide.code.language || "code"}</span>
                        {slide.code.caption && <small>{slide.code.caption}</small>}
                      </div>
                    )}
                    <pre>
                      <code>{slide.code.content}</code>
                    </pre>
                  </div>
                </div>
              ) : (
                <ol className="od-slide-list">
                  {slide.bullets.map((bullet, i) => (
                    <li key={i} className="slide-bullet">
                      <span className="od-slide-num" aria-hidden>
                        {i + 1}
                      </span>
                      <span>{bulletText(bullet, i)}</span>
                    </li>
                  ))}
                </ol>
              )}
              {slide.highlight && (
                <aside className="od-slide-highlight">
                  <span>Ghi nhớ</span>
                  <p>{field("highlight", "Sửa ghi nhớ trên slide", 300)}</p>
                </aside>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
}
