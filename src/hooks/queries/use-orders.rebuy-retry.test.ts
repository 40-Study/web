/**
 * Review 29/11 #7: rebuyRetryMessage in giờ "mua lại sau HH:mm" theo múi giờ máy người dùng (toLocaleTimeString không
 * timeZone), trái quy ước giờ Việt Nam của lib/vn-datetime.ts. Đổi TZ tiến trình sang UTC để giờ máy khác giờ VN.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { rebuyRetryMessage } from "./use-orders";

const verifying = (retryAfterAt: unknown) =>
  new ApiError(409, "ERR_PAYMENT_VERIFYING", "Đơn trước đang đối chiếu", undefined, { retry_after_at: retryAfterAt });

let savedTz: string | undefined;
beforeEach(() => {
  savedTz = process.env.TZ;
  process.env.TZ = "UTC";
});
afterEach(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

describe("rebuyRetryMessage — giờ Việt Nam", () => {
  it("cùng ngày theo giờ VN: chỉ in HH:mm giờ VN", () => {
    // 09:15 UTC = 16:15 giờ VN, cùng ngày 30/11 giờ VN với 08:00 giờ VN.
    expect(rebuyRetryMessage(verifying("2026-11-30T09:15:00Z"), new Date("2026-11-30T01:00:00Z"))).toBe(
      "Đơn trước của bạn đã huỷ. Có thể mua lại sau 16:15."
    );
  });

  it("khác ngày theo giờ VN dù cùng ngày theo UTC: in kèm ngày VN", () => {
    // 18:30 UTC 30/11 = 01:30 ngày 01/12 giờ VN; "now" 10:00 UTC 30/11 = 17:00 ngày 30/11 giờ VN.
    expect(rebuyRetryMessage(verifying("2026-11-30T18:30:00Z"), new Date("2026-11-30T10:00:00Z"))).toBe(
      "Đơn trước của bạn đã huỷ. Có thể mua lại sau 01:30 ngày 01/12."
    );
  });

  it("thiếu hoặc sai retry_after_at: null", () => {
    expect(rebuyRetryMessage(verifying(undefined))).toBeNull();
    expect(rebuyRetryMessage(verifying("không phải ngày"))).toBeNull();
  });
});
