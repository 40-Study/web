/**
 * GV xoá bản ghi thêm từ link: chỉ bản link ngoài (kể cả đã lưu về), hỏi xác nhận, lỗi backend hiện tiếng Việt, xoá xong
 * tải lại danh sách.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import type { LivestreamRecording } from "@/services/livestream-recording.service";

const svc = vi.hoisted(() => ({ deleteExternal: vi.fn(), list: vi.fn() }));
vi.mock("@/services/livestream-recording.service", async (orig) => ({
  ...(await orig<typeof import("@/services/livestream-recording.service")>()),
  livestreamRecordingService: svc,
}));

import { DeleteExternalRecordingAction } from "./external-recording-delete-action";
import { isDeletableExternalRecording } from "@/services/livestream-recording.service";
import { renderWithProviders } from "@/test/utils";

const ext = (over: Partial<LivestreamRecording> = {}): LivestreamRecording => ({
  id: "r1",
  status: "completed",
  started_at: "2026-10-09T01:55:00Z",
  ended_at: null,
  duration_seconds: 312,
  playback_url: "https://playback.eeo.cn/a.mp4",
  source: "external",
  import_status: "none",
  part: null,
  ...over,
});

beforeEach(() => {
  Object.values(svc).forEach((fn) => fn.mockReset());
});

describe("isDeletableExternalRecording", () => {
  it("link ngoài (chưa lưu, lỗi lưu) và bản đã lưu về từ link: xoá được; đang lưu hoặc bản ghi hình trong phòng: không", () => {
    expect(isDeletableExternalRecording(ext())).toBe(true);
    expect(isDeletableExternalRecording(ext({ import_status: "failed" }))).toBe(true);
    expect(isDeletableExternalRecording(ext({ source: "hosted", import_status: "done" }))).toBe(true);
    expect(isDeletableExternalRecording(ext({ import_status: "pending" }))).toBe(false);
    expect(isDeletableExternalRecording(ext({ source: "hosted", import_status: "none" }))).toBe(false);
    expect(isDeletableExternalRecording({})).toBe(false);
  });
});

describe("DeleteExternalRecordingAction", () => {
  it("bản ghi hình trong phòng: không có nút Xoá", () => {
    const { container } = renderWithProviders(
      <DeleteExternalRecordingAction sessionId="s1" rec={ext({ source: "hosted", import_status: "none" })} />
    );
    expect(container.textContent).toBe("");
  });

  it("bấm Xoá -> hộp xác nhận; Giữ lại thì không gọi API; xác nhận thì xoá và tải lại danh sách", async () => {
    svc.deleteExternal.mockResolvedValue({ recording_id: "r1" });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    renderWithProviders(<DeleteExternalRecordingAction sessionId="s1" rec={ext({ source: "hosted", import_status: "done" })} />, {
      queryClient,
    });
    fireEvent.click(screen.getByRole("button", { name: "Xoá bản ghi bắt đầu 09/10/2026 08:55" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Tệp đã lưu về hệ thống cũng bị xoá.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Giữ lại" }));
    expect(svc.deleteExternal).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Xoá bản ghi bắt đầu 09/10/2026 08:55" }));
    const again = await screen.findByRole("dialog");
    fireEvent.click(within(again).getByRole("button", { name: "Xoá bản ghi" }));
    await waitFor(() => expect(svc.deleteExternal).toHaveBeenCalledWith("s1", "r1"));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["livestream-recordings", "s1"] }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("backend từ chối (đang lưu về): hiện câu tiếng Việt của backend trong hộp xác nhận", async () => {
    svc.deleteExternal.mockRejectedValue(
      new ApiError(409, "RECORDING_IMPORT_PENDING", "RECORDING_IMPORT_PENDING", undefined, {
        message: "Bản ghi đang được lưu về hệ thống, chờ xong rồi xoá.",
      })
    );
    renderWithProviders(<DeleteExternalRecordingAction sessionId="s1" rec={ext()} />);
    fireEvent.click(screen.getByRole("button", { name: /Xoá bản ghi bắt đầu/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).not.toContain("Tệp đã lưu về hệ thống");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá bản ghi" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("Bản ghi đang được lưu về hệ thống, chờ xong rồi xoá.");
  });

  it("409 rồi danh sách tải lại thấy đang lưu về: hộp vẫn mở với câu lỗi, đóng rồi thì không tự mở lại khi xoá được trở lại", async () => {
    svc.deleteExternal.mockRejectedValue(
      new ApiError(409, "RECORDING_IMPORT_PENDING", "RECORDING_IMPORT_PENDING", undefined, {
        message: "Bản ghi đang được lưu về hệ thống, chờ xong rồi xoá.",
      })
    );
    const { rerender } = renderWithProviders(<DeleteExternalRecordingAction sessionId="s1" rec={ext()} />);
    fireEvent.click(screen.getByRole("button", { name: /Xoá bản ghi bắt đầu/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá bản ghi" }));
    await within(dialog).findByRole("alert");
    // Danh sách tải lại: dòng đang lưu về.
    rerender(<DeleteExternalRecordingAction sessionId="s1" rec={ext({ import_status: "pending" })} />);
    expect(screen.getByRole("dialog").textContent).toContain("Bản ghi đang được lưu về hệ thống, chờ xong rồi xoá.");
    expect(screen.queryByRole("button", { name: /Xoá bản ghi bắt đầu/ })).toBeNull();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Giữ lại" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Lưu xong, dòng xoá được trở lại: chỉ hiện lại nút, hộp không tự mở.
    rerender(<DeleteExternalRecordingAction sessionId="s1" rec={ext({ source: "hosted", import_status: "done" })} />);
    expect(screen.getByRole("button", { name: /Xoá bản ghi bắt đầu/ })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("câu lỗi 409 dưới dòng biến mất khi dòng đổi trạng thái (lưu về xong)", async () => {
    svc.deleteExternal.mockRejectedValue(
      new ApiError(409, "RECORDING_IMPORT_PENDING", "RECORDING_IMPORT_PENDING", undefined, {
        message: "Bản ghi đang được lưu về hệ thống, chờ xong rồi xoá.",
      })
    );
    const { rerender } = renderWithProviders(<DeleteExternalRecordingAction sessionId="s1" rec={ext({ import_status: "failed" })} />);
    fireEvent.click(screen.getByRole("button", { name: /Xoá bản ghi bắt đầu/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá bản ghi" }));
    await within(dialog).findByRole("alert");
    fireEvent.click(within(dialog).getByRole("button", { name: "Giữ lại" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // Hộp đã đóng, dòng chưa đổi: câu lỗi còn dưới dòng.
    expect(screen.getByRole("alert").textContent).toContain("đang được lưu về hệ thống");
    // Lưu về xong: câu lỗi cũ không còn đúng, bỏ đi.
    rerender(<DeleteExternalRecordingAction sessionId="s1" rec={ext({ import_status: "done" })} />);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByRole("button", { name: /Xoá bản ghi bắt đầu/ })).toBeTruthy();
  });

  it("xoá xong: bỏ dòng khỏi cache ngay và chuyển focus sang dòng kế bên", async () => {
    svc.deleteExternal.mockResolvedValue({ recording_id: "r1" });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    queryClient.setQueryData(["livestream-recordings", "s1"], [ext(), ext({ id: "r2" })]);
    vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
    renderWithProviders(
      <ul data-recording-list tabIndex={-1}>
        <li>
          <DeleteExternalRecordingAction sessionId="s1" rec={ext()} />
        </li>
        <li>
          <button type="button">Dòng kế</button>
        </li>
      </ul>,
      { queryClient }
    );
    fireEvent.click(screen.getByRole("button", { name: /Xoá bản ghi bắt đầu/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Xoá bản ghi" }));
    await waitFor(() =>
      expect(queryClient.getQueryData<LivestreamRecording[]>(["livestream-recordings", "s1"])?.map((r) => r.id)).toEqual(["r2"])
    );
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Dòng kế"));
  });
});
