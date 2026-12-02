/**
 * Trang xem lại bản ghi: GV/quản trị có form thêm bản ghi từ link và nút lưu link ngoài về hệ thống; học viên chỉ xem.
 */
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const svc = vi.hoisted(() => ({ listWithMeta: vi.fn(), addExternal: vi.fn(), importExternal: vi.fn(), deleteExternal: vi.fn() }));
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
  svc.listWithMeta.mockReset();
  // Backend cũ: không có can_manage, trang xét theo vai trò.
  svc.listWithMeta.mockResolvedValue({ recordings: [externalRec] });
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

  it("backend trả can_manage=false (GV của lớp khác): không có công cụ dù vai là giảng viên", async () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    svc.listWithMeta.mockResolvedValue({ recordings: [externalRec], canManage: false });
    renderWithProviders(<SessionRecordingsPage />);
    expect(await screen.findByText("Link ngoài")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("form", { name: "Thêm bản ghi từ link" })).toBeNull());
    expect(screen.queryByRole("button", { name: "Lưu về hệ thống" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Xoá bản ghi/ })).toBeNull();
  });

  it("backend trả can_manage=true: có công cụ (kể cả khi vai đang dùng không phải giảng viên, vd. host)", async () => {
    useAuthStore.setState({ activeRole: "STUDENT" });
    svc.listWithMeta.mockResolvedValue({ recordings: [externalRec], canManage: true });
    renderWithProviders(<SessionRecordingsPage />);
    expect(await screen.findByRole("button", { name: "Lưu về hệ thống" })).toBeTruthy();
    expect(screen.getByRole("form", { name: "Thêm bản ghi từ link" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Xoá bản ghi/ })).toBeTruthy();
  });
});
