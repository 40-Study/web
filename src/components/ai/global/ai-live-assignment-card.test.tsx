import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const publishAiDraft = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());

vi.mock("@/services/assignment.service", () => ({ assignmentService: { publishAiDraft } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: vi.fn(), info: vi.fn() } }));

import { ApiError, NetworkError } from "@/lib/errors";
import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";
import { AiActionCards } from "./ai-action-cards";
import { AI_DRAFT_EXPIRED_MESSAGE } from "./ai-live-assignment-executor";
import { LiveAssignmentPublishProvider } from "./ai-live-assignment-publish-context";

const code = (verification: string): AiChatAction => ({
  kind: "create_live_assignment",
  target_id: "draft-1",
  label: "Giao bài: Tổng hai số",
  payload: { kind: "code", title: "Tổng hai số", session_id: "s1", duration_minutes: 15, tests_total: 5, tests_hidden: 3, questions: 0, languages: "python, cpp", verification },
});
const mc: AiChatAction = {
  kind: "create_live_assignment",
  target_id: "draft-2",
  label: "Giao bài: Ôn hooks",
  payload: { kind: "multiple_choice", title: "Ôn hooks", duration_minutes: 10, questions: 8, verification: "skipped" },
};

function Harness({
  actions,
  onStatus = vi.fn(),
  onPublished,
}: {
  actions: AiChatAction[];
  onStatus?: (i: number, s: ChatActionStatus) => boolean | void;
  onPublished?: (p: { assignmentId: string; title: string }) => void;
}) {
  return (
    <LiveAssignmentPublishProvider value={onPublished ?? null}>
      <AiActionCards actions={actions} onStatus={onStatus} />
    </LiveAssignmentPublishProvider>
  );
}

beforeEach(() => {
  publishAiDraft.mockReset().mockResolvedValue({ id: "asg-9", title: "Tổng hai số", session_id: "s1", kind: "code", end_time: null });
  toastSuccess.mockReset();
});

describe("thẻ Giao bài tập (phòng live)", () => {
  it("hiện tiêu đề, loại, ngôn ngữ, số test (có ẩn), hạn và huy hiệu đã chạy thử; chưa gọi API", () => {
    render(<Harness actions={[code("passed")]} />);
    expect(screen.getByText("Tổng hai số")).toBeTruthy();
    expect(screen.getByText("Loại: Code")).toBeTruthy();
    expect(screen.getByText("Ngôn ngữ: python, cpp")).toBeTruthy();
    expect(screen.getByText("5 test (3 ẩn)")).toBeTruthy();
    expect(screen.getByText("Hạn: 15 phút")).toBeTruthy();
    expect(screen.getByText("Đã chạy thử lời giải mẫu: 5/5 test đúng")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Giao ngay" })).toBeTruthy();
    expect(publishAiDraft).not.toHaveBeenCalled();
  });

  it("cảnh báo khi chưa chạy thử hoặc máy chấm bận", () => {
    const { unmount } = render(<Harness actions={[code("skipped")]} />);
    expect(screen.getByText("Chưa chạy thử test")).toBeTruthy();
    unmount();
    render(<Harness actions={[code("judge_unavailable")]} />);
    expect(screen.getByText("Máy chấm bận, chưa kiểm được test")).toBeTruthy();
  });

  it("trắc nghiệm: hiện số câu, không có huy hiệu chạy thử", () => {
    render(<Harness actions={[mc]} />);
    expect(screen.getByText("Loại: Trắc nghiệm")).toBeTruthy();
    expect(screen.getByText("8 câu")).toBeTruthy();
    expect(screen.getByText("Hạn: 10 phút")).toBeTruthy();
    expect(screen.queryByText(/chạy thử/i)).toBeNull();
  });

  it("Giao ngay: gọi publish đúng mã bản nháp, ghi trạng thái sending -> sent và báo phòng", async () => {
    const onStatus = vi.fn();
    const onPublished = vi.fn();
    render(<Harness actions={[code("passed")]} onStatus={onStatus} onPublished={onPublished} />);
    fireEvent.click(screen.getByRole("button", { name: "Giao ngay" }));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(0, "sent"));
    expect(publishAiDraft).toHaveBeenCalledWith("draft-1");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "sent"]);
    expect(onPublished).toHaveBeenCalledWith({ assignmentId: "asg-9", title: "Tổng hai số" });
    expect(toastSuccess).toHaveBeenCalledWith("Đã giao bài tập", expect.anything());
  });

  it("404 AI_DRAFT_NOT_FOUND: báo bản nháp hết hạn, trả thẻ về pending và không báo phòng", async () => {
    publishAiDraft.mockRejectedValue(new ApiError(404, "AI_DRAFT_NOT_FOUND", "not found"));
    const onStatus = vi.fn();
    const onPublished = vi.fn();
    render(<Harness actions={[code("passed")]} onStatus={onStatus} onPublished={onPublished} />);
    fireEvent.click(screen.getByRole("button", { name: "Giao ngay" }));
    expect((await screen.findByRole("alert")).textContent).toBe(AI_DRAFT_EXPIRED_MESSAGE);
    expect(AI_DRAFT_EXPIRED_MESSAGE).toBe("Bản nháp đã hết hạn hoặc đã được giao. Hãy nhờ AI soạn lại.");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "pending"]);
    expect(onPublished).not.toHaveBeenCalled();
  });

  it("mất mạng giữa chừng: giữ sending để không giao trùng", async () => {
    publishAiDraft.mockRejectedValue(new NetworkError());
    const onStatus = vi.fn();
    render(<Harness actions={[code("passed")]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Giao ngay" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Chưa rõ bài đã được giao/);
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending"]);
  });

  it("thẻ đã được giao ở nơi khác (giữ chỗ bị từ chối): không gọi API", async () => {
    render(<Harness actions={[code("passed")]} onStatus={() => false} />);
    fireEvent.click(screen.getByRole("button", { name: "Giao ngay" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Giao ngay" })).toBeTruthy());
    expect(publishAiDraft).not.toHaveBeenCalled();
  });

  it("trạng thái đã giao và đã bỏ qua hiện dòng kết quả", () => {
    const { unmount } = render(<AiActionCards actions={[code("passed")]} statuses={["sent"]} onStatus={vi.fn()} />);
    expect(screen.getByText(/Đã giao bài tập · Tổng hai số/)).toBeTruthy();
    unmount();
    render(<AiActionCards actions={[code("passed")]} statuses={["dismissed"]} onStatus={vi.fn()} />);
    expect(screen.getByText(/Đã bỏ đề xuất/)).toBeTruthy();
  });
});
