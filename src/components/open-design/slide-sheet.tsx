import { SlideText } from "./slide-text";
import { cn } from "@/lib/utils";
import type { TeachingSlide } from "@/lib/open-design/project";

/**
 * Một slide 16:9 (container query `cqw`). Mỗi layout có bố cục riêng:
 * cover — bìa đậm màu nhấn; content — danh sách đánh số; split — hai cột thẻ đối chiếu;
 * summary — lưới thẻ tổng kết. `highlight` thành khối nhấn (ý cốt lõi / công thức).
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
  const field = (key: "title" | "subtitle" | "highlight", label: string, maxLength: number) => (
    <SlideText
      value={slide[key] ?? ""}
      label={label}
      maxLength={maxLength}
      onChange={onChange ? (value) => onChange({ [key]: value }) : undefined}
    />
  );
  const bulletText = (bullet: string, index: number) => (
    <SlideText
      value={bullet}
      label={`Sửa ý chính ${index + 1} trên slide`}
      maxLength={240}
      onChange={
        onChange
          ? (value) =>
              onChange({
                bullets: slide.bullets.map((text, i) => (i === index ? value : text)),
              })
          : undefined
      }
    />
  );
  const half = Math.ceil(slide.bullets.length / 2);
  return (
    <article
      data-layout={slide.layout}
      className={cn(
        "slide-sheet od-slide relative w-full border shadow-card",
        compact && "pointer-events-none"
      )}
      aria-label={`Slide ${index + 1}: ${slide.title}`}
    >
      <span className="od-slide-deco" aria-hidden />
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
              {slide.layout === "split" ? (
                <div className="od-slide-split">
                  {[slide.bullets.slice(0, half), slide.bullets.slice(half)].map((col, c) => (
                    <div key={c} className="od-slide-col">
                      {col.map((bullet, i) => (
                        <p key={i} className="slide-bullet">
                          {bulletText(bullet, c * half + i)}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              ) : slide.layout === "summary" ? (
                <ul className="od-slide-summary">
                  {slide.bullets.map((bullet, i) => (
                    <li key={i} className="slide-bullet">
                      <span className="od-slide-check" aria-hidden>
                        ✓
                      </span>
                      {bulletText(bullet, i)}
                    </li>
                  ))}
                </ul>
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
