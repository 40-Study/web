import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/**
 * Trắc nghiệm: đáp án học viên đã chọn không được bị xoá khi cấu hình câu hỏi được tính lại (bài nộp cũ tải về
 * muộn làm `code` đổi). Trước đây lựa chọn bị đặt lại -1 nên "Nộp bài" báo chưa trả lời hết.
 */
const MC = JSON.stringify({
  type: "multiple_choice",
  questions: [
    { question: "2+2?", answers: ["Bốn", "Năm"], correctIndex: 0 },
    { question: "3+3?", answers: ["Sáu", "Bảy"], correctIndex: 0 },
  ],
});
const post = vi.hoisted(() => vi.fn());
const releaseMine = vi.hoisted(() => ({ fn: (_: unknown) => {} }));

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/meet/RichTextEditor", () => ({
  default: () => null,
  RichTextViewer: ({ content }: { content: string }) => <span>{content}</span>,
}));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return {
    ...actual,
    api: {
      get: vi.fn((path: string) => {
        if (path.includes("/sandbox")) {
          return Promise.resolve({ assignment: { id: "a1", title: "T", starter_code: MC, language: [] }, sample_tests: [] });
        }
        // Bài nộp cũ về muộn, sau khi học viên đã chọn đáp án.
        return new Promise((resolve) => (releaseMine.fn = resolve));
      }),
      post,
    },
  };
});

import AssignmentWorkOverlay from "./AssignmentWorkOverlay";

describe("AssignmentWorkOverlay: trắc nghiệm giữ đáp án đã chọn", () => {
  it("bài nộp cũ tải về sau khi chọn đáp án: lựa chọn vẫn còn và được gửi khi nộp", async () => {
    post.mockResolvedValue({});
    render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);

    fireEvent.click(await screen.findByText("Bốn"));
    fireEvent.click(screen.getByText("Bảy"));
    await act(async () => {
      releaseMine.fn({
        data: [{ id: "old", language: "json", code: JSON.stringify({ answers: [1, 1], score: 0 }), verdict: "wrong_answer" }],
      });
    });

    fireEvent.click(screen.getAllByText("Nộp bài")[0]);
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(JSON.parse(post.mock.calls[0][1].code)).toEqual({ answers: [0, 1] });
    expect(screen.queryByText(/Chưa trả lời hết/)).toBeNull();
  });
});
