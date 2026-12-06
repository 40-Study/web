import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
        resultAvailable={false}
        resultOpen={false}
        onResult={() => {}}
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

describe("AI Studio: tiêu đề ForteX AI mở menu", () => {
  const menu = (props: { locked?: boolean; canCreate?: boolean; configured?: boolean } = {}) => {
    const onNew = vi.fn();
    const onSkills = vi.fn();
    render(
      <StudioToolbar
        configured={props.configured ?? true}
        locked={props.locked ?? false}
        canCreate={props.canCreate ?? true}
        showResult={false}
        onShowResult={() => {}}
        historyOpen={false}
        onHistory={() => {}}
        onNew={onNew}
        onSkills={onSkills}
      />
    );
    return { onNew, onSkills };
  };

  it("tiêu đề là nút ForteX AI trong h1; menu có trạng thái AI, Tạo mới và Skills", async () => {
    const { onNew, onSkills } = menu();
    expect(screen.getByRole("heading", { level: 1, name: "ForteX AI" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "ForteX AI" }));
    expect(screen.getByRole("status").textContent).toContain("ForteX AI sẵn sàng");
    await userEvent.click(screen.getByRole("menuitem", { name: "Tạo mới" }));
    expect(onNew).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "ForteX AI" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Skills" }));
    expect(onSkills).toHaveBeenCalledTimes(1);
  });

  it("chưa cấu hình AI thì menu báo; đang chạy thì Tạo mới và Skills bị khoá", async () => {
    menu({ configured: false, locked: true });
    await userEvent.click(screen.getByRole("button", { name: "ForteX AI" }));
    expect(screen.getByRole("status").textContent).toContain("Chưa cấu hình AI");
    expect(screen.getByRole("menuitem", { name: "Tạo mới" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("menuitem", { name: "Skills" }).getAttribute("aria-disabled")).toBe("true");
  });
});

describe("AI Studio: hành động bên phải thanh trên", () => {
  it("hiện nội dung truyền vào `actions` ở bên phải tiêu đề", () => {
    render(
      <StudioToolbar
        configured
        locked={false}
        canCreate
        showResult={false}
        onShowResult={() => {}}
        historyOpen={false}
        onHistory={() => {}}
        onNew={() => {}}
        onSkills={() => {}}
        actions={<button type="button">Dạy ngay</button>}
      />
    );
    const header = screen.getByRole("banner");
    expect(header.lastElementChild?.textContent).toBe("Dạy ngay");
  });
});

describe("AI Studio: mở lại panel kết quả từ đầu trang", () => {
  const toolbar = (showResult: boolean, onShowResult = () => {}) => (
    <StudioToolbar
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
