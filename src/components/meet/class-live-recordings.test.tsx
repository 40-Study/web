import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const liveSessions = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useLiveSessions: (...a: unknown[]) => liveSessions(...a) }));

import { ClassLiveRecordings } from "./class-live-recordings";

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
});
