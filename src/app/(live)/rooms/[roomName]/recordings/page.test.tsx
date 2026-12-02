/**
 * Trang xem lại bản ghi: GV/quản trị có form thêm bản ghi từ link và nút lưu link ngoài về hệ thống; học viên chỉ xem.
 */
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const svc = vi.hoisted(() => ({ list: vi.fn(), addExternal: vi.fn(), importExternal: vi.fn() }));
vi.mock("@/services/livestream-recording.service", async (orig) => ({
  ...(await orig<typeof import("@/services/livestream-recording.service")>()),
  livestreamRecordingService: svc,
}));
vi.mock("next/navigation", () => ({ useParams: () => ({ roomName: "s1" }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../back-to-classes-link", () => ({ BackToClassesLink: () => null }));

import SessionRecordingsPage from "./page";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

const externalRec = {
  id: "r1", status: "completed", started_at: "2026-10-09T01:55:00Z", ended_at: null, duration_seconds: 312,
  playback_url: "https://cdn.example.com/a.mp4", source: "external", import_status: "none", part: null,
};

beforeEach(() => {
  svc.list.mockReset();
  svc.list.mockResolvedValue([externalRec]);
});
afterEach(() => useAuthStore.setState({ activeRole: null }));

describe("SessionRecordingsPage", () => {
  it("giảng viên: có form 'Thêm bản ghi từ link' và nút 'Lưu về hệ thống' cho bản ghi link ngoài", async () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    renderWithProviders(<SessionRecordingsPage />);
    expect(await screen.findByRole("button", { name: "Lưu về hệ thống" })).toBeTruthy();
    expect(screen.getByRole("form", { name: "Thêm bản ghi từ link" })).toBeTruthy();
    expect(screen.getByText("Link ngoài")).toBeTruthy();
  });

  it("học viên: chỉ xem, không có form và không có nút lưu", async () => {
    useAuthStore.setState({ activeRole: "STUDENT" });
    renderWithProviders(<SessionRecordingsPage />);
    expect(await screen.findByText("Link ngoài")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Thêm bản ghi từ link" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu về hệ thống" })).toBeNull();
  });
});
