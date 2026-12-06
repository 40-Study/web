/**
 * Panel lịch sử hội thoại của AI Studio (desktop): mở rộng là danh sách có tìm kiếm, thu gọn là thanh biểu tượng có
 * tooltip; lựa chọn được nhớ (localStorage có try/catch), chưa có thì mặc định theo độ rộng cửa sổ.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudioHistoryPanel } from "./studio-history-panel";
import { useStudioHistoryCollapsed } from "./use-studio-history-collapsed";
import { newProject } from "@/lib/open-design/project";

const projects = [
  { ...newProject(), id: "a", title: "Bài Git" },
  { ...newProject(), id: "b", title: "Trắc nghiệm Python" },
];

function setWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
}

function Harness(props: Partial<Parameters<typeof StudioHistoryPanel>[0]> = {}) {
  const { collapsed, toggle, animate } = useStudioHistoryCollapsed();
  return (
    <StudioHistoryPanel
      collapsed={collapsed}
      animate={animate}
      onToggle={toggle}
      projects={projects}
      selectedID="a"
      locked={false}
      canCreate
      resultAvailable={false}
      resultOpen={false}
      onResult={() => {}}
      onNew={() => {}}
      onSkills={() => {}}
      onSelect={() => {}}
      onDelete={() => {}}
      {...props}
    />
  );
}
const panel = () => screen.getByRole("complementary", { name: "Lịch sử hội thoại" });

describe("StudioHistoryPanel", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setWidth(1024);
  });

  it("chưa có lựa chọn nhớ: dưới 1440 thu gọn, từ 1440 trở lên mở sẵn", async () => {
    setWidth(1280);
    const first = render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-12"));
    first.unmount();
    setWidth(1440);
    render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
  });

  it("bấm nút đóng mở: đổi độ rộng, nhớ lựa chọn và ưu tiên hơn độ rộng cửa sổ khi tải lại", async () => {
    setWidth(1280);
    const first = render(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "Mở rộng lịch sử" }));
    expect(panel().className).toContain("w-[300px]");
    expect(localStorage.getItem("studio-history-collapsed")).toBe("0");
    expect(screen.getByRole("button", { name: "Thu gọn lịch sử" }).getAttribute("aria-expanded")).toBe("true");
    first.unmount();
    render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn lịch sử" }));
    expect(panel().className).toContain("w-12");
    expect(localStorage.getItem("studio-history-collapsed")).toBe("1");
  });

  it("tải lại: áp dụng giá trị nhớ không chuyển động, rồi mới bật chuyển động", async () => {
    localStorage.setItem("studio-history-collapsed", "0");
    setWidth(1280);
    render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
    expect(panel().className).not.toContain("transition-[width]");
    await waitFor(() => expect(panel().className).toContain("transition-[width]"));
  });

  it("localStorage ném lỗi: vẫn đóng mở được trong phiên", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    setWidth(1280);
    render(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "Mở rộng lịch sử" }));
    expect(panel().className).toContain("w-[300px]");
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn lịch sử" }));
    expect(panel().className).toContain("w-12");
  });

  it("mở rộng: danh sách, hội thoại hiện tại có aria-current, chọn / mới / Skills / xoá gọi đúng callback", () => {
    localStorage.setItem("studio-history-collapsed", "0");
    const onSelect = vi.fn();
    const onNew = vi.fn();
    const onSkills = vi.fn();
    const onDelete = vi.fn();
    render(<Harness onSelect={onSelect} onNew={onNew} onSkills={onSkills} onDelete={onDelete} />);
    return waitFor(() => expect(panel().className).toContain("w-[300px]")).then(() => {
      expect(screen.getByRole("listitem", { current: true }).textContent).toContain("Bài Git");
      fireEvent.click(screen.getByRole("button", { name: "Trắc nghiệm Python" }));
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
      fireEvent.click(screen.getByRole("button", { name: /Hội thoại mới/ }));
      expect(onNew).toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Skills" }));
      expect(onSkills).toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Xoá hội thoại" }));
      expect(onDelete).toHaveBeenCalled();
    });
  });

  it("tìm kiếm lọc theo tên, không khớp thì báo trống", async () => {
    localStorage.setItem("studio-history-collapsed", "0");
    render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
    expect(screen.queryByRole("textbox", { name: "Tìm hội thoại" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tìm hội thoại" }));
    const search = screen.getByRole("textbox", { name: "Tìm hội thoại" });
    fireEvent.change(search, { target: { value: "python" } });
    expect(screen.queryByRole("button", { name: "Bài Git" })).toBeNull();
    expect(screen.getByRole("button", { name: "Trắc nghiệm Python" })).toBeTruthy();
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByText("Không có hội thoại nào khớp.")).toBeTruthy();
  });

  it("tìm kiếm: Escape đóng ô tìm, xoá chữ đã gõ và trả tiêu điểm về hàng Tìm hội thoại", async () => {
    localStorage.setItem("studio-history-collapsed", "0");
    render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
    fireEvent.click(screen.getByRole("button", { name: "Tìm hội thoại" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Tìm hội thoại" }), { target: { value: "python" } });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Tìm hội thoại" }), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Tìm hội thoại" })).toBeNull();
    expect(screen.getByRole("button", { name: "Bài Git" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Tìm hội thoại" })));
  });

  it("hàng Kết quả: tắt khi chưa có bản nháp; có thì bật tắt panel kết quả và báo aria-pressed", async () => {
    localStorage.setItem("studio-history-collapsed", "0");
    const onResult = vi.fn();
    const none = render(<Harness onResult={onResult} />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
    expect((screen.getByRole("button", { name: "Kết quả" }) as HTMLButtonElement).disabled).toBe(true);
    none.unmount();
    render(<Harness resultAvailable resultOpen onResult={onResult} />);
    const row = await screen.findByRole("button", { name: "Kết quả" });
    expect(row.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(row);
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it("tiêu đề panel là AI Studio và nhãn danh sách là Gần đây", async () => {
    localStorage.setItem("studio-history-collapsed", "0");
    render(<Harness />);
    await waitFor(() => expect(panel().className).toContain("w-[300px]"));
    expect(screen.getByRole("heading", { name: "AI Studio" })).toBeTruthy();
    expect(screen.getByText("Gần đây")).toBeTruthy();
  });

  it("thu gọn: thanh biểu tượng có tên truy cập, hội thoại hiện tại đánh dấu, tooltip khi rê chuột", async () => {
    setWidth(1280);
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await waitFor(() => expect(panel().className).toContain("w-12"));
    const rail = within(screen.getByRole("navigation", { name: "Hội thoại gần đây" }));
    expect(rail.getByRole("button", { name: "Bài Git" }).getAttribute("aria-current")).toBe("true");
    expect(rail.getByRole("button", { name: "Trắc nghiệm Python" }).getAttribute("aria-current")).toBeNull();
    fireEvent.click(rail.getByRole("button", { name: "Trắc nghiệm Python" }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    expect(screen.getByRole("button", { name: "Hội thoại mới" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Skills" })).toBeTruthy();
    await userEvent.hover(rail.getByRole("button", { name: "Bài Git" }));
    expect((await screen.findByRole("tooltip")).textContent).toBe("Bài Git");
  });

  it("đang chạy (khoá): không chọn, không tạo mới", async () => {
    setWidth(1280);
    render(<Harness locked />);
    await waitFor(() => expect(panel().className).toContain("w-12"));
    expect((screen.getByRole("button", { name: "Hội thoại mới" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bài Git" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
