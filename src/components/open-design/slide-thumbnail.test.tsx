import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SlideThumbnail } from "./slide-thumbnail";
import type { TeachingSlide } from "@/lib/open-design/project";

const visual = (html: string | undefined, title = "Sơ đồ vòng lặp") =>
  ({ layout: "visual", title, visual_html: html }) as unknown as TeachingSlide;

describe("SlideThumbnail visual", () => {
  it("vẽ ảnh SVG thật cho slide visual có svg an toàn, không dựng iframe", () => {
    const { container } = render(
      <SlideThumbnail slide={visual('<svg viewBox="0 0 10 10"><rect/></svg>')} index={0} total={1} />
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("img")?.getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
  });

  it("không có svg an toàn thì hiện khung giữ chỗ kèm tên slide", () => {
    const { container } = render(
      <SlideThumbnail slide={visual("<div onclick=\"x()\">hi</div>")} index={0} total={1} />
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("Sơ đồ vòng lặp");
  });

  it("ảnh lỗi thì quay về khung giữ chỗ", () => {
    const { container } = render(
      <SlideThumbnail slide={visual('<svg viewBox="0 0 10 10"></svg>')} index={0} total={1} />
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("Sơ đồ vòng lặp");
  });
});
