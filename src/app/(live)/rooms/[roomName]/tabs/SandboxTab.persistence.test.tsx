import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";

// Monaco thật không chạy trong jsdom: thay bằng ô nhập có cùng giao diện value/onChange.
vi.mock("next/dynamic", () => ({
  default: () =>
    function EditorStub(props: { value?: string; language?: string; onChange?: (v: string) => void }) {
      return (
        <textarea
          aria-label="editor"
          data-language={props.language}
          value={props.value}
          onChange={(e) => props.onChange?.(e.target.value)}
        />
      );
    },
}));
vi.mock("@/lib/meet/api", () => ({ api: { post: vi.fn(), get: vi.fn() } }));

import SandboxTab from "./SandboxTab";

const editor = () => screen.getByLabelText("editor") as HTMLTextAreaElement;

async function pickLanguage(label: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("combobox", { name: "Ngôn ngữ" }));
  await user.click(screen.getByRole("option", { name: label }));
}

function loginAs(id: string) {
  useAuthStore.setState({ user: { id } as never });
}

beforeEach(() => {
  localStorage.clear();
  loginAs("u1");
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});

describe("SandboxTab — mã mẫu theo ngôn ngữ", () => {
  it("đổi ngôn ngữ khi chưa sửa: mã mẫu đổi theo ngôn ngữ mới", async () => {
    render(<SandboxTab sessionId="s1" />);
    expect(editor().value).toContain("def main()");
    await pickLanguage("C++");
    expect(editor().value).toContain("#include <iostream>");
    expect(editor().value).not.toContain("def main()");
    expect(editor().dataset.language).toBe("cpp");
    await pickLanguage("Java");
    expect(editor().value).toContain("public class Main");
  });

  it("đổi ngôn ngữ sau khi đã sửa: giữ nguyên mã người dùng", async () => {
    render(<SandboxTab sessionId="s1" />);
    await userEvent.setup().type(editor(), "# của tôi");
    const edited = editor().value;
    expect(edited).toContain("# của tôi");
    await pickLanguage("JavaScript");
    expect(editor().value).toBe(edited);
  });
});

describe("SandboxTab — giữ nháp khi đóng rồi mở lại", () => {
  it("giữ mã đã sửa và ngôn ngữ đã chọn", async () => {
    const first = render(<SandboxTab sessionId="s1" />);
    await pickLanguage("C++");
    await userEvent.setup().type(editor(), "// nháp");
    const written = editor().value;
    first.unmount();

    render(<SandboxTab sessionId="s1" />);
    expect(editor().value).toBe(written);
    expect(editor().dataset.language).toBe("cpp");
    expect(screen.getAllByText("main.cpp").length).toBeGreaterThan(0);
  });

  it("người dùng khác không thấy nháp của người trước", async () => {
    const first = render(<SandboxTab sessionId="s1" />);
    await pickLanguage("C++");
    first.unmount();

    loginAs("u2");
    render(<SandboxTab sessionId="s1" />);
    expect(editor().value).toContain("def main()");
    expect(editor().dataset.language).toBe("python");
  });
});
