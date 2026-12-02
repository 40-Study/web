/**
 * GV thêm bản ghi từ link ngoài cho buổi đã kết thúc và lưu link ngoài về hệ thống (pending / done / failed).
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const svc = vi.hoisted(() => ({ addExternal: vi.fn(), importExternal: vi.fn(), list: vi.fn() }));
vi.mock("@/services/livestream-recording.service", async (orig) => ({
  ...(await orig<typeof import("@/services/livestream-recording.service")>()),
  livestreamRecordingService: svc,
}));

import {
  AddExternalRecordingForm,
  externalRecordingErrorMessage,
  ImportExternalRecordingAction,
  isHttpUrl,
} from "./external-recording-teacher-tools";
import { renderWithProviders } from "@/test/utils";

const ext = (over: Partial<LivestreamRecording> = {}): LivestreamRecording => ({
  id: "r1",
  status: "completed",
  started_at: "2026-10-09T01:55:00Z",
  ended_at: null,
  duration_seconds: 312,
  playback_url: "https://cdn.example.com/a.mp4",
  source: "external",
  import_status: "none",
  part: null,
  ...over,
});

beforeEach(() => {
  Object.values(svc).forEach((fn) => fn.mockReset());
});

describe("AddExternalRecordingForm", () => {
  it("chặn link không phải http(s) ở client, không gọi API", () => {
    renderWithProviders(<AddExternalRecordingForm sessionId="s1" />);
    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "ftp://x/a.mp4" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    expect(screen.getByRole("alert").textContent).toBe("Nhập link bắt đầu bằng http:// hoặc https://.");
    expect(svc.addExternal).not.toHaveBeenCalled();
    expect(isHttpUrl("https://cdn.example.com/a.mp4")).toBe(true);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
  });

  it("gửi url (đã cắt khoảng trắng), số phần và thời lượng (phút -> giây); bỏ trống thì không gửi", async () => {
    svc.addExternal.mockResolvedValue(ext());
    renderWithProviders(<AddExternalRecordingForm sessionId="s1" />);
    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "  https://cdn.example.com/a.mp4 " } });
    fireEvent.change(screen.getByLabelText("Phần (tuỳ chọn)"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Thời lượng, phút (tuỳ chọn)"), { target: { value: "32.7" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    await waitFor(() =>
      expect(svc.addExternal).toHaveBeenCalledWith("s1", { url: "https://cdn.example.com/a.mp4", part: 2, duration_seconds: 1962 })
    );
    expect(await screen.findByRole("status")).toBeTruthy();
    expect((screen.getByLabelText("Link bản ghi") as HTMLInputElement).value).toBe("");

    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "https://cdn.example.com/b.mp4" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    await waitFor(() => expect(svc.addExternal).toHaveBeenLastCalledWith("s1", { url: "https://cdn.example.com/b.mp4" }));
  });

  it("số phần / thời lượng ngoài giới hạn của backend bị chặn ở client", () => {
    renderWithProviders(<AddExternalRecordingForm sessionId="s1" />);
    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "https://cdn.example.com/a.mp4" } });
    fireEvent.change(screen.getByLabelText("Phần (tuỳ chọn)"), { target: { value: "101" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    expect(screen.getByRole("alert").textContent).toBe("Số phần phải là số nguyên từ 1 đến 100.");
    fireEvent.change(screen.getByLabelText("Phần (tuỳ chọn)"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Thời lượng, phút (tuỳ chọn)"), { target: { value: "1441" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    expect(screen.getByRole("alert").textContent).toBe("Thời lượng phải từ 0 đến 1440 phút.");
    expect(svc.addExternal).not.toHaveBeenCalled();
  });

  it("lỗi backend: hiện lý do tiếng Việt trong body (mã nằm ở message của ApiError)", async () => {
    svc.addExternal.mockRejectedValue(
      new ApiError(400, "RECORDING_URL_INVALID", "RECORDING_URL_INVALID", undefined, {
        message: "Link phải thuộc nền tảng được phép (playback.eeo.cn).",
        code: "RECORDING_URL_INVALID",
        error: "RECORDING_URL_INVALID",
      })
    );
    renderWithProviders(<AddExternalRecordingForm sessionId="s1" />);
    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "https://cdn.example.com/a.mp4" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Link phải thuộc nền tảng được phép (playback.eeo.cn).");
  });

  it("không có câu tiếng Việt trong body: dịch theo mã", () => {
    expect(externalRecordingErrorMessage(new ApiError(400, "RECORDING_URL_INVALID", "RECORDING_URL_INVALID"), "x")).toBe(
      "Link không hợp lệ: chỉ nhận link https từ nguồn được phép (playback.eeo.cn)."
    );
    expect(externalRecordingErrorMessage(new ApiError(409, "RECORDING_NO_SOURCE", "RECORDING_NO_SOURCE"), "x")).toBe(
      "Bản ghi này không có link ngoài để lưu về."
    );
  });
});

describe("ImportExternalRecordingAction", () => {
  it("chưa lưu: bấm 'Lưu về hệ thống' gọi import đúng phiên + bản ghi", async () => {
    svc.importExternal.mockResolvedValue({ recording_id: "r1", import_status: "pending" });
    renderWithProviders(<ImportExternalRecordingAction sessionId="s1" rec={ext()} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu về hệ thống" }));
    await waitFor(() => expect(svc.importExternal).toHaveBeenCalledWith("s1", "r1"));
  });

  it("pending: báo đang lưu, không có nút; lưu xong (backend trả hosted): không còn thao tác", () => {
    const { rerender, container } = renderWithProviders(
      <ImportExternalRecordingAction sessionId="s1" rec={ext({ import_status: "pending" })} />
    );
    expect(screen.getByRole("status").textContent).toContain("Đang lưu về hệ thống");
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<ImportExternalRecordingAction sessionId="s1" rec={ext({ source: "hosted", import_status: "done" })} />);
    expect(container.textContent).toBe("");
  });

  it("failed: báo thất bại và 'Thử lưu lại'; bản ghi hệ thống thì không có thao tác", () => {
    const { rerender, container } = renderWithProviders(
      <ImportExternalRecordingAction sessionId="s1" rec={ext({ import_status: "failed" })} />
    );
    expect(screen.getByRole("alert").textContent).toBe("Lưu về hệ thống thất bại (link có thể đã hết hạn hoặc quá lớn).");
    rerender(<ImportExternalRecordingAction sessionId="s1" rec={ext({ import_status: "failed", import_error: "Link gốc trả HTTP 403." })} />);
    expect(screen.getByRole("alert").textContent).toBe("Lưu về thất bại: Link gốc trả HTTP 403.");
    expect(screen.getByRole("button", { name: "Thử lưu lại" })).toBeTruthy();
    rerender(<ImportExternalRecordingAction sessionId="s1" rec={ext({ source: "hosted" })} />);
    expect(container.textContent).toBe("");
  });
});
