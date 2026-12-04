/**
 * G9: đoạn video tua lại nhiều (contract C1 GET /teacher/courses/:courseId/rewind-heatmap?lesson_id=).
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { RewindHeatmapSection, formatClock, topRewindBuckets } from "./rewind-heatmap-section";
import { NotFoundError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const HEATMAP = {
  lesson_id: "l1",
  duration_seconds: 3725,
  buckets: [
    { from_seconds: 0, to_seconds: 30, rewind_count: 0 },
    { from_seconds: 30, to_seconds: 60, rewind_count: 5 },
    { from_seconds: 60, to_seconds: 90, rewind_count: 12 },
    { from_seconds: 90, to_seconds: 120, rewind_count: 5 },
  ],
};

function mockBackend(heatmap: () => unknown) {
  mockApi.get.mockImplementation((url: string) => {
    if (url === "/courses/mine") return Promise.resolve(envelope({ courses: [{ id: "co1", title: "Go cơ bản" }], total: 1 }));
    if (url === "/courses/co1/sections") return Promise.resolve(envelope([{ id: "s1", course_id: "co1", title: "Chương 1", display_order: 1 }]));
    if (url === "/sections/s1/lessons") return Promise.resolve(envelope([{ id: "l1", section_id: "s1", title: "Biến và kiểu", display_order: 1 }]));
    if (url === "/teacher/courses/co1/rewind-heatmap") {
      try {
        return Promise.resolve(envelope(heatmap()));
      } catch (e) {
        return Promise.reject(e);
      }
    }
    return Promise.reject(new Error(`unmocked ${url}`));
  });
}

async function pick(trigger: RegExp, option: string) {
  // Trigger bị disabled tới khi danh sách tải xong; Radix chỉ dựng các mục khi mở nên phải chờ trigger bật rồi mới bấm.
  const el = (await screen.findByRole("combobox", { name: trigger })) as HTMLButtonElement;
  await waitFor(() => expect(el.disabled).toBe(false));
  fireEvent.click(el);
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function pickLesson() {
  await pick(/Chọn khoá học/, "Go cơ bản");
  await pick(/Chọn chương/, "Chương 1");
  await pick(/Chọn bài học/, "Biến và kiểu");
}

beforeEach(() => resetMockApi());

describe("RewindHeatmapSection", () => {
  it("formatClock và topRewindBuckets", () => {
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(topRewindBuckets(HEATMAP.buckets).map((b) => b.from_seconds)).toEqual([60, 30, 90]);
  });

  it("chọn khoá → chương → bài thì hiện các đoạn tua lại nhiều nhất", async () => {
    mockBackend(() => HEATMAP);
    renderWithProviders(<RewindHeatmapSection />);
    await pickLesson();
    const top = within(await screen.findByTestId("rewind-top"));
    expect(top.getAllByRole("listitem")[0].textContent).toBe("01:00–01:30: 12 lượt tua lại");
    expect(mockApi.get).toHaveBeenCalledWith("/teacher/courses/co1/rewind-heatmap", { params: { lesson_id: "l1" } });
    expect(screen.getByText(/Video dài 1:02:05/)).toBeTruthy();
  });

  it("route chưa có (404) thì hiện câu chưa có dữ liệu, không báo lỗi", async () => {
    mockBackend(() => {
      throw new NotFoundError("Cannot GET");
    });
    renderWithProviders(<RewindHeatmapSection />);
    await pickLesson();
    expect(await screen.findByText("Chưa có dữ liệu tua lại cho bài học này.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
