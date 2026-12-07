/**
 * Cuộc thi code: thí sinh chưa bấm "Bắt đầu thi code" thì chưa nhận đề (backend trả `problems: []`), nên chỉ thấy màn
 * "Sẵn sàng" với số bài thật; bấm bắt đầu mới hiện đề bài.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContestCodeSession, ContestDetail } from "@/types/contest";

const service = vi.hoisted(() => ({ session: vi.fn(), start: vi.fn(), finish: vi.fn(), judge: vi.fn() }));
vi.mock("@/services/contest-code.service", () => ({ contestCodeService: service }));
vi.mock("@/components/code-workspace/monaco-source-editor", () => ({ MonacoSourceEditor: () => <div data-testid="editor" /> }));
vi.mock("./contest-leaderboard", () => ({ ContestLeaderboard: () => null }));

import { ContestCodePlayer } from "./contest-code-player";

const detail = { id: "c1", slug: "thu-thach", title: "Thử thách", duration_minutes: 180 } as ContestDetail;
const base: ContestCodeSession = {
  problems: [], problem_count: 2, submissions: [], started_at: null, deadline_at: null, finished_at: null,
  server_time: new Date().toISOString(), score: 0, total_points: 200, can_submit: false,
};
const started: ContestCodeSession = {
  ...base,
  started_at: new Date().toISOString(),
  deadline_at: new Date(Date.now() + 3_600_000).toISOString(),
  can_submit: true,
  problems: [
    { id: "p1", title: "Đảo chuỗi", description: "Đề bài bí mật", difficulty: "EASY", points: 100, samples: [], time_limit_seconds: 2, memory_limit_mb: 128 },
    { id: "p2", title: "Tổng hai số", description: "Đề thứ hai", difficulty: "EASY", points: 100, samples: [], time_limit_seconds: 2, memory_limit_mb: 128 },
  ],
};

function renderPlayer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ContestCodePlayer detail={detail} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset());
});

describe("ContestCodePlayer — chưa bắt đầu", () => {
  it("chỉ hiện màn Sẵn sàng với số bài thật, không hiện đề", async () => {
    service.session.mockResolvedValue(base);
    renderPlayer();

    expect(await screen.findByText("Sẵn sàng thử sức?")).toBeTruthy();
    expect(screen.getByText(/2 bài lập trình/)).toBeTruthy();
    expect(screen.queryByLabelText("Đề bài lập trình")).toBeNull();
    expect(screen.queryByTestId("editor")).toBeNull();
  });

  it("bấm Bắt đầu thi code thì hiện đề bài", async () => {
    service.session.mockResolvedValue(base);
    service.start.mockResolvedValue(started);
    renderPlayer();

    fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu thi code" }));
    expect(await screen.findByLabelText("Đề bài lập trình")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Đề bài bí mật")).toBeTruthy());
    expect(screen.queryByText("Sẵn sàng thử sức?")).toBeNull();
  });
});
