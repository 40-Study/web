import { afterEach, describe, expect, it, vi } from "vitest";
import { publishRoomData, ROOM_DATA_SEND_ERROR } from "./room-data-send";

describe("publishRoomData — không nuốt lỗi gửi dữ liệu phòng", () => {
  afterEach(() => vi.restoreAllMocks());

  it("gửi reliable trên topic whiteboard và trả true khi thành công", async () => {
    const publishData = vi.fn().mockResolvedValue(undefined);
    const onError = vi.fn();
    await expect(publishRoomData({ publishData }, { type: "hand_raise", name: "An" }, onError)).resolves.toBe(true);
    expect(publishData).toHaveBeenCalledWith(expect.anything(), { reliable: true, topic: "whiteboard" });
    expect(JSON.parse(new TextDecoder().decode(publishData.mock.calls[0][0]))).toEqual({ type: "hand_raise", name: "An" });
    expect(onError).not.toHaveBeenCalled();
  });

  it("gửi lỗi (vd mất quyền publish data) thì log và báo người dùng", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const publishData = vi.fn().mockRejectedValue(new Error("insufficient permissions"));
    const onError = vi.fn();
    await expect(publishRoomData({ publishData }, { type: "share_request" }, onError)).resolves.toBe(false);
    expect(err).toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(ROOM_DATA_SEND_ERROR);
  });

  it("con trỏ chuột gửi unreliable, lỗi chỉ log không dội thông báo", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const publishData = vi.fn().mockRejectedValue(new Error("x"));
    const onError = vi.fn();
    await publishRoomData({ publishData }, { type: "cursor" }, onError);
    expect(publishData).toHaveBeenCalledWith(expect.anything(), { reliable: false, topic: "whiteboard" });
    expect(err).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
