/**
 * GV thêm bản ghi từ link ngoài cho buổi đã kết thúc và lưu link ngoài về hệ thống (pending / done / failed).
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { ApiError, RateLimitError } from "@/lib/errors";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const svc = vi.hoisted(() => ({ addExternal: vi.fn(), importExternal: vi.fn(), list: vi.fn() }));
vi.mock("@/services/livestream-recording.service", async (orig) => ({
  ...(await orig<typeof import("@/services/livestream-recording.service")>()),
  livestreamRecordingService: svc,
}));

import { AddExternalRecordingForm, externalRecordingErrorMessage, isHttpsUrl } from "./external-recording-teacher-tools";
import { ImportExternalRecordingAction } from "./external-recording-import-action";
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
  it("chỉ nhận https như backend; lỗi gắn vào ô link qua aria-invalid + aria-describedby; gõ lại thì xoá lỗi", () => {
    renderWithProviders(<AddExternalRecordingForm sessionId="s1" />);
    const input = screen.getByLabelText("Link bản ghi");
    fireEvent.change(input, { target: { value: "http://cdn.example.com/a.mp4" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Nhập link bắt đầu bằng https://.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe(alert.id);
    expect(screen.getByLabelText("Phần (tuỳ chọn)").getAttribute("aria-invalid")).toBeNull();
    expect(svc.addExternal).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "https://cdn.example.com/a.mp4" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(isHttpsUrl("https://cdn.example.com/a.mp4")).toBe(true);
    expect(isHttpsUrl("http://cdn.example.com/a.mp4")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
  });

  it("gửi url (đã cắt khoảng trắng), số phần và thời lượng (phút -> giây); bỏ trống thì không gửi", async () => {
    svc.addExternal.mockResolvedValue(ext());
    renderWithProviders(<AddExternalRecordingForm sessionId="s1" />);
    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "  https://cdn.example.com/a.mp4 " } });
    fireEvent.change(screen.getByLabelText("Phần (tuỳ chọn)"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Thời lượng (phút, tuỳ chọn)"), { target: { value: "32.7" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm bản ghi" }));
    await waitFor(() =>
      expect(svc.addExternal).toHaveBeenCalledWith("s1", { url: "https://cdn.example.com/a.mp4", part: 2, duration_seconds: 1962 })
    );
    expect((await screen.findByRole("status")).textContent).toBe("Đã thêm bản ghi.");
    expect((screen.getByLabelText("Link bản ghi") as HTMLInputElement).value).toBe("");
    // Gõ link tiếp theo thì "Đã thêm bản ghi." biến mất.
    fireEvent.change(screen.getByLabelText("Link bản ghi"), { target: { value: "h" } });
    expect(screen.queryByRole("status")).toBeNull();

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
    fireEvent.change(screen.getByLabelText("Thời lượng (phút, tuỳ chọn)"), { target: { value: "1441" } });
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
    expect(screen.getByLabelText("Link bản ghi").getAttribute("aria-invalid")).toBe("true");
  });

  it("429 RECORDING_IMPORT_BUSY (RateLimitError): giữ câu tiếng Việt của backend; không có câu thì dịch theo mã", () => {
    const busy = new RateLimitError(undefined, {
      code: "RECORDING_IMPORT_BUSY",
      message: "Hệ thống đang lưu bản ghi khác, thử lại sau ít phút.",
    });
    expect(externalRecordingErrorMessage(busy, "x")).toBe("Hệ thống đang lưu bản ghi khác, thử lại sau ít phút.");
    expect(externalRecordingErrorMessage(new ApiError(409, "RECORDING_LIMIT_REACHED", "RECORDING_LIMIT_REACHED"), "x")).toBe(
      "Buổi học đã đủ số bản ghi từ link cho phép."
    );
    expect(
      externalRecordingErrorMessage(
        new ApiError(409, "CLASS_ARCHIVED", "CLASS_ARCHIVED", undefined, { message: "Lớp đã lưu trữ, không thêm bản ghi được." }),
        "x"
      )
    ).toBe("Lớp đã lưu trữ, không thêm bản ghi được.");
    // 503: message là câu chung của api-client, vẫn dịch theo mã.
    expect(externalRecordingErrorMessage(new ApiError(503, "RECORDING_UNAVAILABLE", "Máy chủ đang gặp sự cố."), "x")).toBe(
      "Chức năng ghi hình chưa được bật trên máy chủ. Liên hệ quản trị viên."
    );
  });

  it("buổi chưa kết thúc: không dùng câu 'Chỉ ghi hình được...' của ghi hình trong phòng", () => {
    const expected = "Buổi học chưa kết thúc nên chưa thêm bản ghi từ link được.";
    expect(externalRecordingErrorMessage(new ApiError(409, "RECORDING_SESSION_NOT_ENDED", "RECORDING_SESSION_NOT_ENDED"), "x")).toBe(expected);
    expect(externalRecordingErrorMessage(new ApiError(409, "LIVESTREAM_STATE_CONFLICT", "LIVESTREAM_STATE_CONFLICT"), "x")).toBe(expected);
  });

  it("không có câu tiếng Việt trong body: dịch theo mã", () => {
    expect(externalRecordingErrorMessage(new ApiError(400, "RECORDING_URL_INVALID", "RECORDING_URL_INVALID"), "x")).toBe(
      "Link không hợp lệ: chỉ nhận link https từ nguồn được phép."
    );
    expect(externalRecordingErrorMessage(new ApiError(409, "RECORDING_NO_SOURCE", "RECORDING_NO_SOURCE"), "x")).toBe(
      "Bản ghi này không có link ngoài để lưu về."
    );
  });
});

describe("ImportExternalRecordingAction", () => {
  it("chưa lưu: bấm 'Lưu về hệ thống' gọi import đúng phiên + bản ghi", async () => {
    svc.importExternal.mockResolvedValue({ recording_id: "r1", import_status: "pending" });
    // Client giữ cache (client test mặc định gcTime 0 sẽ xoá ngay dữ liệu không có observer).
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    queryClient.setQueryData(["livestream-recordings", "s1"], [ext()]);
    renderWithProviders(<ImportExternalRecordingAction sessionId="s1" rec={ext()} />, { queryClient });
    fireEvent.click(screen.getByRole("button", { name: "Lưu về hệ thống" }));
    await waitFor(() => expect(svc.importExternal).toHaveBeenCalledWith("s1", "r1"));
    // Cache được cập nhật "pending" ngay, không chờ lần tải lại.
    await waitFor(() =>
      expect(queryClient.getQueryData<LivestreamRecording[]>(["livestream-recordings", "s1"])?.[0].import_status).toBe("pending")
    );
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
    // Trạng thái lưu không dùng role=alert (nhiều dòng lỗi không bị đọc dồn khi mở trang).
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Lưu về hệ thống thất bại (link có thể đã hết hạn hoặc quá lớn).")).toBeTruthy();
    rerender(<ImportExternalRecordingAction sessionId="s1" rec={ext({ import_status: "failed", import_error: "Link gốc trả HTTP 403." })} />);
    expect(screen.getByText("Lưu về thất bại: Link gốc trả HTTP 403.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lưu lại" })).toBeTruthy();
    rerender(<ImportExternalRecordingAction sessionId="s1" rec={ext({ source: "hosted" })} />);
    expect(container.textContent).toBe("");
  });
});
