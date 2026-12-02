import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ScrollFadeStrip } from "./scroll-fade-strip";

const original = {
  scrollWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollWidth"),
  clientWidth: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth"),
};
function setSize(scrollWidth: number, clientWidth: number) {
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", { configurable: true, get: () => scrollWidth });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => clientWidth });
}
afterEach(() => {
  for (const [key, desc] of Object.entries(original)) {
    if (desc) Object.defineProperty(HTMLElement.prototype, key, desc);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  }
});

describe("ScrollFadeStrip", () => {
  it("thanh vừa màn hình: không có mép mờ nào", () => {
    setSize(300, 300);
    const { container } = render(<ScrollFadeStrip><span>tab</span></ScrollFadeStrip>);
    expect(container.querySelector("[data-fade]")).toBeNull();
  });

  it("thanh tràn: chỉ mép phải mờ lúc đầu; cuộn giữa thì cả hai; cuộn hết thì chỉ mép trái", () => {
    setSize(500, 300);
    const { container } = render(<ScrollFadeStrip><span>tab</span></ScrollFadeStrip>);
    const scroller = container.firstElementChild!.firstElementChild as HTMLElement;
    const fades = () => [...container.querySelectorAll("[data-fade]")].map((n) => n.getAttribute("data-fade"));
    expect(fades()).toEqual(["end"]);

    // jsdom không cuộn thật: gán scrollLeft trực tiếp trên phần tử.
    let left = 0;
    Object.defineProperty(scroller, "scrollLeft", { configurable: true, get: () => left });
    left = 100;
    act(() => { fireEvent.scroll(scroller); });
    expect(fades()).toEqual(["start", "end"]);

    left = 200;
    act(() => { fireEvent.scroll(scroller); });
    expect(fades()).toEqual(["start"]);
  });

  it("mép mờ chỉ để trang trí: ẩn khỏi trình đọc màn hình và không chặn bấm", () => {
    setSize(500, 300);
    const { container } = render(<ScrollFadeStrip><span>tab</span></ScrollFadeStrip>);
    const fade = container.querySelector("[data-fade]") as HTMLElement;
    expect(fade.getAttribute("aria-hidden")).toBe("true");
    expect(fade.className).toContain("pointer-events-none");
  });
});
