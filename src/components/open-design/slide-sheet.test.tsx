import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SlideSheet } from "./slide-sheet";
import type { TeachingSlide } from "@/lib/open-design/project";

const base: TeachingSlide = {
  layout: "content",
  title: "Tiêu đề",
  subtitle: "Phụ đề",
  bullets: ["A", "B"],
  notes: "",
};

describe("AI Studio: slide 16:9", () => {
  it("gắn bố cục và thanh tiến độ theo vị trí slide", () => {
    const { container } = render(<SlideSheet slide={base} index={1} total={4} />);
    const slide = screen.getByLabelText("Slide 2: Tiêu đề");
    expect(slide.getAttribute("data-layout")).toBe("content");
    expect(container.querySelector(".od-slide-progress > span")?.getAttribute("style")).toContain(
      "50%"
    );
  });

  it("slide ít chữ dùng cỡ chữ thường, slide nhiều ý hoặc nhiều chữ thu nhỏ để không tràn", () => {
    const { rerender } = render(<SlideSheet slide={base} index={0} total={1} />);
    expect(screen.getByLabelText("Slide 1: Tiêu đề").getAttribute("data-density")).toBe("normal");
    rerender(
      <SlideSheet
        slide={{ ...base, bullets: ["1", "2", "3", "4", "5"] }}
        index={0}
        total={1}
      />
    );
    expect(screen.getByLabelText("Slide 1: Tiêu đề").getAttribute("data-density")).toBe("dense");
    rerender(
      <SlideSheet slide={{ ...base, bullets: ["x".repeat(240), "y".repeat(120)] }} index={0} total={1} />
    );
    expect(screen.getByLabelText("Slide 1: Tiêu đề").getAttribute("data-density")).toBe("dense");
  });

  it("slide bìa hiện tiêu đề, mô tả và ghi chú ngắn; slide tổng kết hiện từng ý dạng danh sách", () => {
    const { rerender } = render(
      <SlideSheet
        slide={{ ...base, layout: "cover", highlight: "Bài 1", bullets: [] }}
        index={0}
        total={3}
      />
    );
    expect(screen.getByText("Bài 1")).toBeTruthy();
    expect(screen.getByText("Phụ đề")).toBeTruthy();
    rerender(<SlideSheet slide={{ ...base, layout: "summary" }} index={2} total={3} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
