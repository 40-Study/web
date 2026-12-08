import { describe, expect, it, vi } from "vitest";
import { publishPulsePacket } from "./class-pulse-transport";

const bytes = new Uint8Array([1, 2, 3]);

describe("publishPulsePacket", () => {
  it("gửi lên topic class_pulse chỉ tới danh sách chỉ định", async () => {
    const publishData = vi.fn().mockResolvedValue(undefined);
    const ok = await publishPulsePacket({ publishData }, bytes, { reliable: false, destinationIdentities: ["host"] });
    expect(ok).toBe(true);
    expect(publishData).toHaveBeenCalledWith(bytes, { reliable: false, topic: "class_pulse", destinationIdentities: ["host"] });
  });

  it("từ chối gửi khi không có người nhận (LiveKit coi rỗng là cả phòng)", async () => {
    const publishData = vi.fn();
    expect(await publishPulsePacket({ publishData }, bytes, { reliable: true, destinationIdentities: [] })).toBe(false);
    expect(publishData).not.toHaveBeenCalled();
  });

  it("lỗi gửi không ném ra ngoài", async () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => undefined);
    const publishData = vi.fn().mockRejectedValue(new Error("no permission"));
    expect(await publishPulsePacket({ publishData }, bytes, { reliable: true, destinationIdentities: ["host"] })).toBe(false);
    debug.mockRestore();
  });
});
