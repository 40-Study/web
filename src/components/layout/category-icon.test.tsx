import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryIcon, isCategoryIconUrl } from "./category-icon";

describe("CategoryIcon", () => {
  it("tên icon lucide (không phải URL) render svg, không tạo thẻ img", () => {
    const { container } = render(<CategoryIcon icon="calculator" className="w-5" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("URL ảnh vẫn render thẻ img với src gốc", () => {
    const { container } = render(<CategoryIcon icon="https://cdn.example.com/a.png" />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example.com/a.png");
    expect(container.querySelector("svg")).toBeNull();
  });

  it("thiếu hoặc tên lạ thì dùng icon mặc định", () => {
    for (const icon of [undefined, null, "", "tên-không-có"]) {
      const { container, unmount } = render(<CategoryIcon icon={icon} />);
      expect(container.querySelector("img")).toBeNull();
      expect(container.querySelector("svg")).not.toBeNull();
      unmount();
    }
  });

  it("nhận diện URL tuyệt đối, tương đối theo gốc và data URI", () => {
    expect(isCategoryIconUrl("/icons/x.svg")).toBe(true);
    expect(isCategoryIconUrl("//cdn/x.png")).toBe(true);
    expect(isCategoryIconUrl("data:image/png;base64,AAA")).toBe(true);
    expect(isCategoryIconUrl("code")).toBe(false);
  });
});
