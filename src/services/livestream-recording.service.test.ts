import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { livestreamRecordingService } from "./livestream-recording.service";
import { mockApi, resetMockApi } from "@/test/mock-api";

beforeEach(() => resetMockApi());

describe("livestreamRecordingService.listWithMeta", () => {
  it("đọc can_manage ở cấp ngoài của body cùng danh sách", async () => {
    mockApi.get.mockResolvedValue({ data: { message: "success", data: [{ id: "r1" }], can_manage: true } });
    await expect(livestreamRecordingService.listWithMeta("s1")).resolves.toEqual({ recordings: [{ id: "r1" }], canManage: true });
    expect(mockApi.get).toHaveBeenCalledWith("/livestream/s1/recordings");
  });

  it("backend cũ không trả can_manage (hoặc data null): canManage undefined, danh sách rỗng", async () => {
    mockApi.get.mockResolvedValue({ data: { message: "success", data: null } });
    await expect(livestreamRecordingService.listWithMeta("s1")).resolves.toEqual({ recordings: [], canManage: undefined });
    await expect(livestreamRecordingService.list("s1")).resolves.toEqual([]);
  });
});
