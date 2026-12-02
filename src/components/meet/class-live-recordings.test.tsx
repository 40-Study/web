import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const liveSessions = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: (...a: unknown[]) => liveSessions(...a) }));

import { ClassLiveRecordings, sessionTimeLabel } from "./class-live-recordings";

const s = (id: string, classId: string, endedAt: string) => ({ id, class_id: classId, title: `Buổi ${id}`, status: "ended", ended_at: endedAt });

describe("ClassLiveRecordings", () => {
  it("chỉ buổi đã kết thúc của đúng lớp, mới nhất trước, mỗi buổi link tới trang bản ghi", () => {
    liveSessions.mockReturnValue({
      data: { sessions: [s("a", "c1", "2026-11-01T10:00:00Z"), s("b", "c2", "2026-11-02T10:00:00Z"), s("c", "c1", "2026-11-03T10:00:00Z")] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    render(<ClassLiveRecordings classId="c1" />);
    expect(liveSessions).toHaveBeenCalledWith({ status: "ended", page_size: 100 });
    const links = screen.getAllByRole("link", { name: "Xem bản ghi" });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/rooms/c/recordings", "/rooms/a/recordings"]);
    expect(screen.queryByText("Buổi b")).toBeNull();
  });

  it("lớp chưa có buổi live nào kết thúc -> không hiện khối", () => {
    liveSessions.mockReturnValue({ data: { sessions: [] }, isLoading: false, isError: false, refetch: vi.fn() });
    const { container } = render(<ClassLiveRecordings classId="c1" />);
    expect(container.textContent).toBe("");
  });
  it("ghi rõ giờ bắt đầu và kết thúc (giờ VN), không chỉ in giờ kết thúc không nhãn", () => {
    liveSessions.mockReturnValue({
      data: {
        sessions: [
          { id: "x", class_id: "c1", title: "Buổi x", status: "ended", scheduled_at: "2026-10-19T07:30:00Z", started_at: "2026-10-19T07:30:00Z", ended_at: "2026-10-19T07:33:00Z" },
          { id: "y", class_id: "c1", title: "Buổi y", status: "ended", started_at: "2026-10-16T16:30:00Z", ended_at: "2026-10-16T17:30:00Z" },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    render(<ClassLiveRecordings classId="c1" />);
    expect(screen.getByText("Bắt đầu 19/10/2026 14:30 · Kết thúc 14:33")).toBeTruthy();
    // Qua nửa đêm giờ VN: kết thúc in đủ ngày.
    expect(screen.getByText("Bắt đầu 16/10/2026 23:30 · Kết thúc 17/10/2026 00:30")).toBeTruthy();
  });

  it("buổi chưa có giờ kết thúc: chỉ ghi giờ bắt đầu", () => {
    expect(sessionTimeLabel({ scheduled_at: "2026-10-19T07:30:00Z" })).toBe("Bắt đầu 19/10/2026 14:30");
    expect(sessionTimeLabel({ ended_at: "2026-10-19T07:33:00Z" })).toBe("Kết thúc 19/10/2026 14:33");
  });
  it("buổi không có mốc giờ nào xuống cuối, các buổi còn lại vẫn mới nhất trước", () => {
    liveSessions.mockReturnValue({
      data: { sessions: [{ id: "n", class_id: "c1", title: "Buổi n", status: "ended" }, s("a", "c1", "2026-11-01T10:00:00Z"), s("c", "c1", "2026-11-03T10:00:00Z")] },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    render(<ClassLiveRecordings classId="c1" />);
    const links = screen.getAllByRole("link", { name: "Xem bản ghi" });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/rooms/c/recordings", "/rooms/a/recordings", "/rooms/n/recordings"]);
  });
});
