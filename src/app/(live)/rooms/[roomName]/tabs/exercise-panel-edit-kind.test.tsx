import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Sửa một bài trong danh sách giao bài của phòng live phải mở đúng form theo loại bài:
 * bài tự luận không được rơi vào form tạo bài code (ngôn ngữ, test case), và lưu bài tự luận không gửi `language`
 * (PUT /assignments/:id từ chối danh sách ngôn ngữ rỗng).
 */
const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const put = vi.hoisted(() => vi.fn());

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/meet/RichTextEditor", () => ({
  default: ({ content, onChange }: { content?: string; onChange?: (v: string) => void }) => (
    <textarea aria-label="Đề bài" value={content ?? ""} onChange={(e) => onChange?.(e.target.value)} />
  ),
  RichTextViewer: ({ content }: { content: string }) => <span>{content}</span>,
}));
vi.mock("@/lib/meet/auth", () => ({ getMe: async () => ({ id: "host-1" }) }));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get, post, put, delete: vi.fn() } };
});

import ExercisePanel from "./ExercisePanel";

const base = {
  session_id: "s1",
  difficulty: "medium",
  memory_limit: 256,
  is_published: false,
  created_at: "2026-12-07T00:00:00Z",
};
const ESSAY = {
  ...base,
  id: "essay-1",
  title: "Phân tích thuật toán",
  description: "<p>Hãy phân tích</p>",
  language: [],
  starter_code: JSON.stringify({ type: "essay", minWords: 30, maxWords: 300 }),
  time_limit: 900,
};
const CODE = {
  ...base,
  id: "code-1",
  title: "Two Sum",
  description: "đề",
  language: ["python"],
  starter_code: "",
  time_limit: 300,
};

function mockList(items: unknown[]) {
  get.mockImplementation(async (path: string) => {
    if (path.startsWith("/assignments?session_id=")) return { data: items };
    if (path.includes("/testcases")) return { data: [] };
    return { data: [], total: 0 };
  });
}

async function openEdit(title: string) {
  render(<ExercisePanel sessionId="s1" hostId="host-1" onClose={() => {}} />);
  await screen.findByText(title);
  await act(async () => {});
  fireEvent.click(screen.getAllByTitle("Sửa")[0]);
}

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  put.mockReset();
  vi.stubGlobal("alert", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe("ExercisePanel: Sửa theo loại bài", () => {
  it("bài tự luận mở form tự luận với dữ liệu đã lưu, không có ô ngôn ngữ / test case", async () => {
    mockList([ESSAY]);
    await openEdit(ESSAY.title);

    const title = await screen.findByPlaceholderText("Ví dụ: Phân tích thuật toán sắp xếp");
    expect((title as HTMLInputElement).value).toBe(ESSAY.title);
    expect((screen.getByLabelText("Đề bài") as HTMLTextAreaElement).value).toBe(ESSAY.description);
    expect(document.body.textContent).toContain("Sửa bài tập");
    expect(document.body.textContent).toContain("Lưu thay đổi");
    expect(document.body.textContent).not.toContain("Ca kiểm thử");
    expect(screen.queryByLabelText("Ngôn ngữ")).toBeNull();
  });

  it("lưu bài tự luận gọi PUT không kèm language và không tạo bài mới", async () => {
    mockList([ESSAY]);
    put.mockResolvedValue({ data: { id: ESSAY.id } });
    await openEdit(ESSAY.title);
    const title = await screen.findByPlaceholderText("Ví dụ: Phân tích thuật toán sắp xếp");
    fireEvent.change(title, { target: { value: "Tiêu đề mới" } });
    const form = title.closest("form") as HTMLFormElement;
    await act(async () => {
      fireEvent.submit(form);
    });

    expect(post).not.toHaveBeenCalled();
    expect(put).toHaveBeenCalledTimes(1);
    const [path, body] = put.mock.calls[0];
    expect(path).toBe("/assignments/essay-1");
    expect(body.title).toBe("Tiêu đề mới");
    expect("language" in body).toBe(false);
    expect(JSON.parse(body.starter_code)).toEqual({ type: "essay", minWords: 30, maxWords: 300 });
    expect(body.time_limit).toBe(900);
  });

  it("bài code vẫn mở form code", async () => {
    mockList([CODE]);
    await openEdit(CODE.title);
    expect((await screen.findAllByText(/Ca kiểm thử/)).length).toBeGreaterThan(0);
  });

  it("bài code lưu không có test case đủ hai ô bị chặn trước khi gọi API", async () => {
    mockList([CODE]);
    await openEdit(CODE.title);
    const title = await screen.findByPlaceholderText("Ví dụ: Two Sum");
    await act(async () => {
      fireEvent.submit(title.closest("form") as HTMLFormElement);
    });
    expect(put).not.toHaveBeenCalled();
    expect((globalThis.alert as ReturnType<typeof vi.fn>).mock.calls[0][0]).toContain("test case");
  });
});
