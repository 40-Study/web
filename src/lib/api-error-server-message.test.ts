/**
 * Body lỗi `{code, message, error}`: `.message` của ApiError vẫn lấy `error` (nhiều nơi so khớp câu tiếng Anh ở đó), còn
 * `message` của body đi vào `serverMessage`. getErrorMessage hiện `serverMessage` tiếng Việt khi câu ở `error` không có
 * bản dịch; câu có bản dịch và mã riêng vẫn thắng. Backend cũ (message tiếng Anh) không đổi hành vi.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { api } from "./api-client";
import { ApiError } from "./errors";
import { getErrorMessage, translateApiErrorMessage } from "./error-messages";

afterEach(() => vi.restoreAllMocks());

function failWith(status: number, data: unknown) {
  return api.get("/x", {
    adapter: async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError("failed", "ERR_BAD_REQUEST", config, undefined, {
        status, statusText: String(status), headers: {}, config, data,
      });
    },
  });
}

async function caught(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("không ném lỗi");
}

describe("serverMessage", () => {
  it("api-client giữ .message = error, gắn message của body vào serverMessage", async () => {
    const err = await caught(failWith(409, { code: "ERR_CONFLICT", message: "Lớp đã đủ chỗ.", error: "class is full now" }));
    expect(err.message).toBe("class is full now");
    expect(err.serverMessage).toBe("Lớp đã đủ chỗ.");
  });

  it("403/404 cũng mang serverMessage", async () => {
    expect((await caught(failWith(403, { message: "Bạn không có quyền.", error: "nope" }))).serverMessage).toBe("Bạn không có quyền.");
    expect((await caught(failWith(404, { message: "Không thấy.", error: "gone" }))).serverMessage).toBe("Không thấy.");
  });

  it("câu tiếng Anh không có bản dịch -> hiện message tiếng Việt của backend thay cho câu dự phòng", async () => {
    const err = await caught(failWith(409, { code: "ERR_CONFLICT", message: "Thao tác xung đột, hãy tải lại.", error: "some unmapped reason" }));
    expect(getErrorMessage(err, "Dự phòng")).toBe("Thao tác xung đột, hãy tải lại.");
  });

  it("câu tiếng Anh CÓ bản dịch vẫn dùng bản dịch của web", async () => {
    const err = await caught(failWith(409, { code: "ERR_CONFLICT", message: "Thao tác xung đột.", error: "course already in cart" }));
    expect(getErrorMessage(err)).toBe("Khoá học đã có trong giỏ hàng");
  });

  it("mã riêng có bản dịch vẫn thắng", () => {
    expect(translateApiErrorMessage(409, "CLASS_FULL", "x", undefined, "Câu khác.")).toBe("Lớp này vừa hết chỗ. Vui lòng chọn lớp khác.");
  });

  it("backend cũ: message là nhãn tiếng Anh -> giữ hành vi cũ (câu dự phòng)", async () => {
    const err = await caught(failWith(400, { message: "Failed to create exercise", error: "some unmapped reason" }));
    expect(err.serverMessage).toBe("Failed to create exercise");
    expect(getErrorMessage(err, "Không tạo được bài tập")).toBe("Không tạo được bài tập");
  });

  it("5xx vẫn chỉ hiện câu chung", async () => {
    const err = await caught(failWith(500, { code: "ERR_INTERNAL", message: "Đã có lỗi xảy ra.", error: "x" }));
    expect(getErrorMessage(err, "Dự phòng")).toBe("Dự phòng");
  });
});
