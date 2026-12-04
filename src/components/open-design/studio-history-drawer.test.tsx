import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StudioHistoryDrawer } from "./studio-history-drawer";
import { StudioToolbar } from "./studio-toolbar";
import { newProject } from "@/lib/open-design/project";

const a = { ...newProject(), id: "a", title: "Bài A" };
const b = { ...newProject(), id: "b", title: "Bài B" };

function Harness({ onSelect = () => {}, onDelete = () => {} }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <StudioToolbar
        subtitle="x"
        configured
        locked={false}
        canCreate
        showResult={false}
        onShowResult={() => {}}
        historyOpen={open}
        onHistory={() => setOpen(!open)}
        onNew={() => {}}
        onSkills={() => {}}
      />
      <StudioHistoryDrawer
        open={open}
        onClose={() => setOpen(false)}
        projects={[a, b]}
        selectedID="a"
        locked={false}
        canCreate
        onNew={() => {}}
        onSkills={() => {}}
        onSelect={onSelect}
        onDelete={onDelete}
      />
    </>
  );
}

describe("AI Studio: ngăn lịch sử hội thoại", () => {
  it("nút mở trỏ tới ngăn bằng aria-controls và báo trạng thái mở", () => {
    render(<Harness />);
    const toggle = screen.getByRole("button", { name: "Lịch sử hội thoại" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(toggle.getAttribute("aria-controls")!)).toBeTruthy();
  });

  it("mở thì tiêu điểm vào ngăn, Escape đóng và trả tiêu điểm về nút mở", async () => {
    render(<Harness />);
    const toggle = screen.getByRole("button", { name: "Lịch sử hội thoại" });
    toggle.focus();
    fireEvent.click(toggle);
    const drawer = screen.getByLabelText("Hội thoại AI");
    expect(document.activeElement).toBe(drawer);
    fireEvent.keyDown(drawer, { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() => expect(document.activeElement).toBe(toggle));
  });

  it("chọn hội thoại khác và xoá hội thoại đang mở gọi đúng callback", () => {
    const onSelect = vi.fn();
    const onDelete = vi.fn();
    render(<Harness onSelect={onSelect} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử hội thoại" }));
    fireEvent.click(screen.getByRole("button", { name: "Bài B" }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    fireEvent.click(screen.getByRole("button", { name: "Xoá hội thoại" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe("AI Studio: mở lại panel kết quả từ đầu trang", () => {
  const toolbar = (showResult: boolean, onShowResult = () => {}) => (
    <StudioToolbar
      subtitle="x"
      configured
      locked={false}
      canCreate
      showResult={showResult}
      onShowResult={onShowResult}
      historyOpen={false}
      onHistory={() => {}}
      onNew={() => {}}
      onSkills={() => {}}
    />
  );

  it("chỉ hiện nút Xem kết quả khi panel đang đóng và gọi onShowResult", () => {
    const onShowResult = vi.fn();
    const { unmount } = render(toolbar(false));
    expect(screen.queryByRole("button", { name: "Xem kết quả" })).toBeNull();
    unmount();
    render(toolbar(true, onShowResult));
    fireEvent.click(screen.getByRole("button", { name: "Xem kết quả" }));
    expect(onShowResult).toHaveBeenCalledTimes(1);
  });
});
