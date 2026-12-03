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
        showViewSwitch={false}
        mobileView="chat"
        onMobileView={() => {}}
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

describe("AI Studio: chuyển Hội thoại / Kết quả trên màn hình hẹp", () => {
  it("hiện hai nút, đánh dấu màn hình hiện tại và gọi onMobileView", () => {
    const onMobileView = vi.fn();
    render(
      <StudioToolbar
        subtitle="x"
        configured
        locked={false}
        canCreate
        showViewSwitch
        mobileView="chat"
        onMobileView={onMobileView}
        historyOpen={false}
        onHistory={() => {}}
        onNew={() => {}}
        onSkills={() => {}}
      />
    );
    expect(screen.getByRole("radio", { name: "Hội thoại" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Kết quả" }).getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByRole("radio", { name: "Kết quả" }));
    expect(onMobileView).toHaveBeenCalledWith("result");
  });
});
