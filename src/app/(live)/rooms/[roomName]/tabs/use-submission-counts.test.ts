import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get } };
});

import { SUBMISSION_COUNT_REFRESH_MS, useSubmissionCounts } from "./use-submission-counts";

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("useSubmissionCounts", () => {
  it("hỏi lại định kỳ: bài tự luận có học viên nộp sau khi bảng mở thì số tăng lên", async () => {
    let essayTotal = 0;
    get.mockImplementation(async (path: string) => ({ data: [], total: path.includes("/essay-1") ? essayTotal : 0 }));
    const { result } = renderHook(() => useSubmissionCounts(["essay-1"]));
    await act(async () => {});
    expect(result.current["essay-1"]).toBe(0);

    essayTotal = 2;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUBMISSION_COUNT_REFRESH_MS);
    });
    expect(result.current["essay-1"]).toBe(2);
    expect(get).toHaveBeenCalledWith("/submissions/assignment/essay-1?page_size=1");
  });

  it("lần hỏi lỗi giữ số đã có, không ghi đè thành 0", async () => {
    get.mockResolvedValueOnce({ data: [], total: 3 }).mockRejectedValue(new Error("HTTP 500"));
    const { result } = renderHook(() => useSubmissionCounts(["a1"]));
    await act(async () => {});
    expect(result.current.a1).toBe(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUBMISSION_COUNT_REFRESH_MS);
    });
    expect(result.current.a1).toBe(3);
  });

  it("bài chưa từng hỏi được thì không có số (không hiện thẻ 0 giả)", async () => {
    get.mockRejectedValue(new Error("HTTP 403"));
    const { result } = renderHook(() => useSubmissionCounts(["a1"]));
    await act(async () => {});
    expect(result.current.a1).toBeUndefined();
  });

  it("không có bài đã công bố thì không gọi API", async () => {
    renderHook(() => useSubmissionCounts([]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SUBMISSION_COUNT_REFRESH_MS * 2);
    });
    expect(get).not.toHaveBeenCalled();
  });
});
