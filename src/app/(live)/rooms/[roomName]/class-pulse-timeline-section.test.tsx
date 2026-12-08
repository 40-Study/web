import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/services/live-attention-timeline.service", () => ({ liveAttentionTimelineService: { get } }));
vi.mock("./class-pulse-timeline-chart", () => ({
  ClassPulseTimelineChart: ({ points }: { points: { label: string; focusedPct: number }[] }) => (
    <ul data-testid="chart">{points.map((p) => <li key={p.label}>{`${p.label}=${p.focusedPct}`}</li>)}</ul>
  ),
}));

import { ClassPulseTimelineSection } from "./class-pulse-timeline-section";

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ClassPulseTimelineSection sessionId="live-1" />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  get.mockReset();
});

describe("ClassPulseTimelineSection", () => {
  it("vẽ biểu đồ từ các ô backend trả về, đọc theo phiên của phòng", async () => {
    get.mockResolvedValue({
      bin_seconds: 30,
      bins: [
        { bin_start_sec: 0, learners: 4, focused: 3, drifting: 1, distracted: 0 },
        { bin_start_sec: 30, learners: 4, focused: 2, drifting: 1, distracted: 1 },
      ],
    });
    renderSection();
    expect((await screen.findByTestId("chart")).textContent).toBe("00:00=7500:30=50");
    expect(get).toHaveBeenCalledWith("live-1", expect.anything());
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("2/4 học sinh, 50%");
  });

  it("chưa có ô nào thì báo chưa có dữ liệu thay vì vẽ biểu đồ trống", async () => {
    get.mockResolvedValue({ bin_seconds: 30, bins: [] });
    renderSection();
    expect(await screen.findByTestId("pulse-timeline-empty")).toBeTruthy();
    expect(screen.queryByTestId("chart")).toBeNull();
  });

  it("báo lỗi khi backend từ chối và không làm hỏng phần còn lại của ngăn", async () => {
    get.mockRejectedValue(new Error("forbidden"));
    renderSection();
    // Hook thử lại một lần (giãn cách mặc định 1 giây) rồi mới báo lỗi.
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Chưa tải được biểu đồ"), { timeout: 5000 });
    expect(screen.queryByTestId("chart")).toBeNull();
  });

  it("hiện trạng thái đang tải trước khi có dữ liệu", () => {
    get.mockReturnValue(new Promise(() => undefined));
    renderSection();
    expect(screen.getByRole("status").textContent).toContain("Đang tải");
  });
});
