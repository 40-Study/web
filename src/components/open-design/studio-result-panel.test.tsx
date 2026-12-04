import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { artifactSchema, newProject } from "@/lib/open-design/project";
import { ArtifactPane } from "./artifact-pane";
import { readingArtifact } from "./lesson-part-fixtures";
import { StudioConversation } from "./studio-conversation";
import { CHAT_MIN, PANEL_DEFAULT, PANEL_GAP, autoPanelWidth, PANEL_MAX, PANEL_MIN, clampPanelWidth, readPanelWidth } from "./studio-panel-width";
import { StudioResultPanel } from "./studio-result-panel";

const messages = [
  { id: "u1", role: "user" as const, text: "Soạn bài đọc về vòng lặp", files: [], skills: [] },
  { id: "a1", role: "assistant" as const, text: "Đã soạn bài đọc.", files: [], skills: [] },
];

function Harness({ initialOpen = true }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      <StudioConversation
        messages={messages}
        draft={readingArtifact}
        busy={false}
        liveSteps={[]}
        documentCount={0}
        lessonCount={0}
        notice=""
        composer={<div>ô nhập</div>}
        panelOpen={open}
        onOpenResult={() => setOpen(true)}
        save={{ saving: false, disabled: false, onSave: () => {}, onChoose: () => {} }}
      />
      <StudioResultPanel open={open} onClose={() => setOpen(false)} userID="u1">
        <ArtifactPane
          project={newProject("reading")}
          draft={readingArtifact}
          dirty={false}
          busy={false}
          exporting={false}
          valid={artifactSchema.safeParse(readingArtifact).success}
          slideIndex={0}
          onSlideIndex={() => {}}
          tab="preview"
          onTab={() => {}}
          onChange={() => {}}
          onSave={() => {}}
          onRestore={() => {}}
          onTheme={() => {}}
          onPowerPoint={() => {}}
          onHTML={() => {}}
          onJSON={() => {}}
          quizKey={0}
          onClose={() => setOpen(false)}
        />
      </StudioResultPanel>
    </>
  );
}

const originalMatchMedia = window.matchMedia;
/** jsdom không có màn hình thật: giả lập khớp / không khớp "(min-width: 1024px)". */
function setDesktop(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

describe("AI Studio: panel kết quả đóng và mở lại", () => {
  beforeEach(() => {
    localStorage.clear();
    setDesktop(true);
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("mở sẵn, đóng bằng X thì hội thoại chiếm toàn bộ, bấm thẻ kết quả để mở lại", () => {
    render(<Harness />);
    expect(screen.getByRole("complementary", { name: "Kết quả của AI" })).toBeTruthy();
    const card = screen.getByRole("button", { name: new RegExp(readingArtifact.title) });
    expect(card.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Đóng kết quả" }));
    expect(screen.queryByRole("complementary", { name: "Kết quả của AI" })).toBeNull();
    expect(card.getAttribute("aria-expanded")).toBe("false");
    // Hội thoại và thẻ kết quả vẫn còn để mở lại.
    expect(screen.getByText("Đã soạn bài đọc.")).toBeTruthy();

    fireEvent.click(card);
    expect(screen.getByRole("complementary", { name: "Kết quả của AI" })).toBeTruthy();
    expect(card.getAttribute("aria-expanded")).toBe("true");
  });

  it("phím mũi tên trên tay nắm đổi độ rộng và nhớ theo người dùng", () => {
    render(<Harness />);
    const handle = screen.getByRole("separator", { name: /đổi độ rộng/ });
    expect(handle.getAttribute("aria-valuenow")).toBe(String(PANEL_DEFAULT));
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle.getAttribute("aria-valuenow")).toBe(String(PANEL_DEFAULT + 24));
    expect(localStorage.getItem("fortex.studio.result-panel-width.u1")).toBe(String(PANEL_DEFAULT + 24));
  });
});

describe("AI Studio: tay nắm đổi độ rộng", () => {
  const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  let container = 1000;
  beforeEach(() => {
    localStorage.clear();
    setDesktop(true);
    container = 1000;
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => container });
    if (typeof window.PointerEvent === "undefined") {
      window.PointerEvent = class extends MouseEvent {
        pointerId: number;
        constructor(type: string, init: PointerEventInit = {}) {
          super(type, init);
          this.pointerId = init.pointerId ?? 1;
        }
      } as unknown as typeof PointerEvent;
    }
  });
  afterEach(() => {
    if (clientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientWidth);
    window.matchMedia = originalMatchMedia;
  });

  it("độ rộng đã lưu từ màn hình rộng hơn bị kẹp lại khi mở và khi đổi cỡ cửa sổ, cột hội thoại giữ mức tối thiểu", () => {
    localStorage.setItem("fortex.studio.result-panel-width.u1", "900");
    render(<Harness />);
    const handle = screen.getByRole("separator", { name: /đổi độ rộng/ });
    expect(handle.getAttribute("aria-valuenow")).toBe(String(clampPanelWidth(900, 1000)));
    // Cột hội thoại (phần còn lại sau panel và khoảng cách) không dưới mức tối thiểu.
    expect(1000 - PANEL_GAP - Number(handle.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(CHAT_MIN);

    container = 800;
    fireEvent(window, new Event("resize"));
    expect(handle.getAttribute("aria-valuenow")).toBe(String(clampPanelWidth(900, 800)));

    // Cửa sổ rộng lại thì dùng lại độ rộng người dùng đã chọn, không bị mất.
    container = 1600;
    fireEvent(window, new Event("resize"));
    expect(handle.getAttribute("aria-valuenow")).toBe("900");
  });

  it("độ rộng đã lưu 1400 trong vùng làm việc 1280: panel bị kẹp lại, cột hội thoại vẫn đủ mức tối thiểu", () => {
    localStorage.setItem("fortex.studio.result-panel-width.u1", String(PANEL_MAX));
    container = 1280;
    render(<Harness />);
    const handle = screen.getByRole("separator", { name: /đổi độ rộng/ });
    const shown = Number(handle.getAttribute("aria-valuenow"));
    expect(shown).toBeLessThan(PANEL_MAX);
    expect(1280 - PANEL_GAP - shown).toBeGreaterThanOrEqual(CHAT_MIN);
    // Giá trị người dùng đã lưu không bị ghi đè bởi việc kẹp.
    expect(localStorage.getItem("fortex.studio.result-panel-width.u1")).toBe(String(PANEL_MAX));
  });

  it("chưa lưu độ rộng thì tính lại độ rộng mặc định theo chiều cao khi đổi cỡ cửa sổ; kéo tay rồi thì thôi", () => {
    const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
    let height = 1256;
    Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => height });
    try {
      container = 2250;
      render(<Harness />);
      const handle = screen.getByRole("separator", { name: /đổi độ rộng/ });
      expect(handle.getAttribute("aria-valuenow")).toBe(String(autoPanelWidth(2250, 1256)));
      expect(autoPanelWidth(2250, 1256)).toBeGreaterThan(PANEL_DEFAULT);

      container = 1130;
      height = 756;
      fireEvent(window, new Event("resize"));
      expect(handle.getAttribute("aria-valuenow")).toBe(String(PANEL_DEFAULT));

      // Người dùng đã chọn độ rộng: đổi cỡ cửa sổ không tính lại nữa.
      fireEvent.keyDown(handle, { key: "ArrowLeft" });
      const chosen = handle.getAttribute("aria-valuenow");
      container = 2250;
      height = 1256;
      fireEvent(window, new Event("resize"));
      expect(handle.getAttribute("aria-valuenow")).toBe(chosen);
    } finally {
      if (clientHeight) Object.defineProperty(HTMLElement.prototype, "clientHeight", clientHeight);
    }
  });

  it("Home/End đưa tay nắm về nhỏ nhất / rộng nhất cho phép", () => {
    render(<Harness />);
    const handle = screen.getByRole("separator", { name: /đổi độ rộng/ });
    fireEvent.keyDown(handle, { key: "End" });
    expect(handle.getAttribute("aria-valuenow")).toBe(String(clampPanelWidth(PANEL_MAX, 1000)));
    fireEvent.keyDown(handle, { key: "Home" });
    expect(handle.getAttribute("aria-valuenow")).toBe(String(PANEL_MIN));
    expect(localStorage.getItem("fortex.studio.result-panel-width.u1")).toBe(String(PANEL_MIN));
  });

  it("pointercancel và mất quyền bắt con trỏ kết thúc lượt kéo: không kẹt, độ rộng được lưu", () => {
    render(<Harness />);
    const handle = screen.getByRole("separator", { name: /đổi độ rộng/ });
    handle.setPointerCapture = vi.fn();
    handle.releasePointerCapture = vi.fn();
    handle.hasPointerCapture = vi.fn(() => true);

    for (const end of ["pointercancel", "lostpointercapture"]) {
      localStorage.clear();
      fireEvent(handle, new PointerEvent("pointerdown", { clientX: 500, pointerId: 1, bubbles: true }));
      fireEvent(handle, new PointerEvent("pointermove", { clientX: 450, pointerId: 1, bubbles: true }));
      const dragged = handle.getAttribute("aria-valuenow");
      expect(Number(dragged)).toBeGreaterThan(PANEL_MIN);
      fireEvent(handle, new PointerEvent(end, { pointerId: 1, bubbles: true }));
      expect(localStorage.getItem("fortex.studio.result-panel-width.u1")).toBe(dragged);
      // Sau khi kết thúc, di chuyển tiếp không đổi độ rộng nữa.
      fireEvent(handle, new PointerEvent("pointermove", { clientX: 100, pointerId: 1, bubbles: true }));
      expect(handle.getAttribute("aria-valuenow")).toBe(dragged);
    }
  });
});

describe("AI Studio: panel kết quả trên màn hình hẹp", () => {
  beforeEach(() => setDesktop(false));
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("mở thành hộp thoại toàn màn hình, đóng bằng X rồi mở lại từ thẻ kết quả", async () => {
    render(<Harness />);
    expect(screen.getByRole("dialog", { name: "Kết quả của AI" })).toBeTruthy();
    expect(screen.queryByRole("separator")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Đóng kết quả" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: new RegExp(readingArtifact.title) }));
    expect(await screen.findByRole("dialog", { name: "Kết quả của AI" })).toBeTruthy();
  });
});

describe("độ rộng panel kết quả", () => {
  afterEach(() => vi.restoreAllMocks());

  it("giới hạn trong khoảng cho phép và chừa chỗ cho hội thoại", () => {
    expect(clampPanelWidth(100)).toBe(PANEL_MIN);
    expect(clampPanelWidth(5000)).toBe(PANEL_MAX);
    expect(clampPanelWidth(900, 1000)).toBe(1000 - CHAT_MIN - PANEL_GAP);
    expect(clampPanelWidth(900, 600)).toBe(PANEL_MIN);
    expect(clampPanelWidth(700, 1300)).toBe(700);
  });

  it("không đọc được localStorage thì dùng mặc định thay vì ném lỗi", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bị chặn");
    });
    expect(readPanelWidth("u1")).toBe(PANEL_DEFAULT);
  });
});
