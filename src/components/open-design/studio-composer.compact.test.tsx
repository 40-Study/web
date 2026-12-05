/** Ô nhập gọn: một dòng, tự cao lên tới mức tối đa, một hàng nút biểu tượng; giữ nguyên Enter / Shift+Enter / dừng / skill. */
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudioComposer } from "./studio-composer";
import { LessonPickButton } from "./lesson-context-chips";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BUILTIN_SKILLS } from "@/lib/open-design/skills";

function Harness({
  skill = null,
  busy = false,
  onSend = () => {},
  onSkills = () => {},
  initial = "",
}: {
  skill?: (typeof BUILTIN_SKILLS)[number] | null;
  busy?: boolean;
  onSend?: () => void;
  onSkills?: () => void;
  initial?: string;
}) {
  const [prompt, setPrompt] = useState(initial);
  return (
    <StudioComposer
      prompt={prompt}
      onPrompt={setPrompt}
      documents={[]}
      onRemove={() => {}}
      onUpload={() => {}}
      skill={skill}
      onSkills={onSkills}
      count={5}
      onCount={() => {}}
      busy={busy}
      uploading={false}
      configured
      onSend={onSend}
      onCancel={() => {}}
      error=""
      contextAction={<LessonPickButton count={0} disabled={false} onPick={() => {}} />}
    />
  );
}

describe("StudioComposer gọn", () => {
  afterEach(() => {
    cleanup();
    delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight;
  });

  it("một dòng mặc định, nút gắn skill và bài giảng là biểu tượng có tên truy cập", () => {
    render(<Harness />);
    const box = screen.getByLabelText("Nhắn cho AI") as HTMLTextAreaElement;
    expect(box.rows).toBe(1);
    expect(screen.getByRole("button", { name: "Gắn skill" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gắn bài giảng để AI đọc" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đính kèm và skills" })).toBeTruthy();
    // Không còn chữ "Gắn skill" hiển thị trong hàng nút.
    expect(screen.queryByText("Gắn skill")).toBeNull();
  });

  it("cao dần theo nội dung và dừng ở mức tối đa", () => {
    Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", { configurable: true, get: () => 90 });
    const view = render(<Harness initial="a" />);
    expect((screen.getByLabelText("Nhắn cho AI") as HTMLTextAreaElement).style.height).toBe("90px");
    view.unmount();
    Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", { configurable: true, get: () => 900 });
    render(<Harness initial="b" />);
    expect((screen.getByLabelText("Nhắn cho AI") as HTMLTextAreaElement).style.height).toBe("160px");
  });

  it("Enter gửi, Shift+Enter xuống dòng không gửi", async () => {
    const onSend = vi.fn();
    render(<Harness initial="Tạo slide" onSend={onSend} />);
    const box = screen.getByLabelText("Nhắn cho AI");
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("nút gửi tắt khi trống, bật khi có chữ; đang chạy thì là nút Dừng", () => {
    const view = render(<Harness />);
    expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(true);
    view.unmount();
    render(<Harness initial="Xin chào" />);
    expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(false);
    cleanup();
    render(<Harness initial="x" busy />);
    expect(screen.getByRole("button", { name: "Dừng tạo" })).toBeTruthy();
  });

  it("nút skill mở hộp skill; đã gắn skill thì nút biến mất và hiện ô số lượng", async () => {
    const onSkills = vi.fn();
    const view = render(<Harness onSkills={onSkills} />);
    await userEvent.click(screen.getByRole("button", { name: "Gắn skill" }));
    expect(onSkills).toHaveBeenCalledTimes(1);
    view.unmount();
    render(<Harness skill={BUILTIN_SKILLS[0]} />);
    expect(screen.queryByRole("button", { name: "Gắn skill" })).toBeNull();
    expect(screen.getByRole("spinbutton", { name: "Số slide" })).toBeTruthy();
  });

  it("nút bài giảng hiện số bài đã chọn", () => {
    render(
      <TooltipProvider>
        <LessonPickButton count={2} disabled={false} onPick={() => {}} />
      </TooltipProvider>
    );
    expect(screen.getByRole("button", { name: /Chọn bài giảng \(2\/10\)/ })).toBeTruthy();
  });
});
