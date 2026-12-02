import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server-api", () => {
  class HttpError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  }
  return { HttpError, serverApi: { get: vi.fn() } };
});

import { HttpError, serverApi } from "@/lib/server-api";
import { readSessionBrief } from "./read-session-brief";

afterEach(() => vi.clearAllMocks());
const get = serverApi.get as ReturnType<typeof vi.fn>;

describe("readSessionBrief", () => {
  it("đọc chi tiết buổi bằng id đã mã hoá và trả trạng thái + giờ bắt đầu", async () => {
    get.mockResolvedValue({ status: "scheduled", scheduled_at: "2026-12-04T20:30:00+07:00" });
    expect(await readSessionBrief("a/b")).toEqual({ session: { status: "scheduled", scheduled_at: "2026-12-04T20:30:00+07:00" } });
    expect(get).toHaveBeenCalledWith("/livestream/a%2Fb");
  });

  it("lỗi HTTP chỉ ghi lại mã (401, 403, 404), không ném", async () => {
    get.mockRejectedValue(new HttpError(401, "API Error: 401"));
    expect(await readSessionBrief("s1")).toEqual({ fetchStatus: 401 });
    get.mockRejectedValue(new HttpError(403, "API Error: 403"));
    expect(await readSessionBrief("s1")).toEqual({ fetchStatus: 403 });
  });

  it("lỗi mạng (không phải HttpError): coi như không biết gì", async () => {
    get.mockRejectedValue(new Error("ECONNREFUSED"));
    expect(await readSessionBrief("s1")).toEqual({});
  });
});
