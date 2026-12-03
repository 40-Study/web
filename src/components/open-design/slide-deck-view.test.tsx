import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SlideDeckView } from "./slide-deck-view";
import type { TeachingArtifact } from "@/lib/open-design/project";

type Deck = Extract<TeachingArtifact, { kind: "slides" }>;
const deck: Deck = {
  kind: "slides",
  title: "Bộ slide",
  slides: [
    { layout: "cover", title: "Mở đầu", subtitle: "Giới thiệu", bullets: [], notes: "Chào lớp" },
    { layout: "content", title: "Nội dung", subtitle: "", bullets: ["Ý 1", "Ý 2"], notes: "" },
    { layout: "summary", title: "Tổng kết", subtitle: "", bullets: ["Chốt"], notes: "Giao bài" },
  ],
};

function Harness({ editable = false }: { editable?: boolean }) {
  const [index, setIndex] = useState(0);
  return (
    <SlideDeckView
      deck={deck}
      theme="blue"
      slideIndex={index}
      onSlideIndex={setIndex}
      editable={editable}
      onPatch={() => {}}
    />
  );
}

describe("AI Studio: khung xem slide", () => {
  it("dải thumbnail có một nút cho mỗi slide và đánh dấu slide hiện tại", () => {
    render(<Harness />);
    const strip = screen.getByRole("navigation", { name: "Danh sách slide" });
    expect(within(strip).getAllByRole("button")).toHaveLength(3);
    expect(within(strip).getByRole("button", { name: "Chọn slide 1" }).getAttribute("aria-current")).toBe(
      "true"
    );
    fireEvent.click(within(strip).getByRole("button", { name: "Chọn slide 3" }));
    expect(within(strip).getByRole("button", { name: "Chọn slide 3" }).getAttribute("aria-current")).toBe(
      "true"
    );
    expect(screen.getByText("3 / 3")).toBeTruthy();
  });

  it("nút trước/sau và phím mũi tên đổi slide, không vượt hai đầu", () => {
    render(<Harness />);
    const prev = screen.getByRole("button", { name: "Slide trước" }) as HTMLButtonElement;
    const next = screen.getByRole("button", { name: "Slide tiếp" }) as HTMLButtonElement;
    expect(prev.disabled).toBe(true);
    fireEvent.click(next);
    expect(screen.getByText("2 / 3")).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText("Trình xem slide"), { key: "ArrowRight" });
    expect(screen.getByText("3 / 3")).toBeTruthy();
    expect(next.disabled).toBe(true);
    fireEvent.keyDown(screen.getByLabelText("Trình xem slide"), { key: "ArrowLeft" });
    expect(screen.getByText("2 / 3")).toBeTruthy();
  });

  it("ghi chú giảng viên của slide hiện tại nằm trong mục thu gọn", () => {
    render(<Harness />);
    expect(screen.getByText("Chào lớp")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Slide tiếp" }));
    expect(screen.getByText("Chưa có ghi chú cho slide này.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Slide tiếp" }));
    expect(screen.getByText("Giao bài")).toBeTruthy();
  });

  it("phím mũi tên trong ô sửa chữ trên slide không đổi slide", () => {
    render(<Harness editable />);
    const title = screen.getByRole("textbox", { name: "Sửa tiêu đề trên slide" });
    fireEvent.keyDown(title, { key: "ArrowRight" });
    expect(screen.getByText("1 / 3")).toBeTruthy();
  });

  it("slide HTML/SVG nội tuyến chỉ hiện ảnh giữ chỗ trong dải thumbnail, không dựng iframe", () => {
    const visualDeck: Deck = {
      ...deck,
      slides: [{ ...deck.slides[1], layout: "visual", visual_html: "<svg></svg>" }, deck.slides[0]],
    };
    const { container } = render(
      <SlideDeckView
        deck={visualDeck}
        theme="blue"
        slideIndex={1}
        onSlideIndex={() => {}}
        editable={false}
        onPatch={() => {}}
      />
    );
    const strip = container.querySelector("nav")!;
    expect(strip.querySelector("iframe")).toBeNull();
  });
});
