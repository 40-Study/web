import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import { makeOpenClass } from "@/test/open-class-fixture";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { cartService } from "@/services/cart.service";
import { courseService } from "@/services/course.service";
import { openClassService } from "@/services/open-class.service";
import { orderService } from "@/services/order.service";
import { useEnrollCourse } from "@/hooks/use-courses";
import { useAddToCart } from "./use-cart";
import { useCheckPayment, useCreateOrder } from "./use-orders";
import { useOpenClassesByCourse, useSetCartItemClass } from "./use-class-selection";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { wrapper, invalidate };
}
const openClassesInvalidated = (invalidate: { mock: { calls: unknown[][] } }) =>
  invalidate.mock.calls.some(([arg]) => JSON.stringify((arg as { queryKey: unknown }).queryKey).startsWith('["open-classes"'));

beforeEach(() => {
  toast.error.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("useOpenClassesByCourse", () => {
  it("gom lớp theo khoá; khoá nào 404 -> null, khoá nào chưa tải -> undefined", async () => {
    vi.spyOn(openClassService, "list").mockImplementation(async (id) => (id === "c1" ? [makeOpenClass()] : null));
    const { wrapper } = setup();
    const { result } = renderHook(() => useOpenClassesByCourse(["c1", "c2"]), { wrapper });
    expect(result.current.byCourse.c1.classes).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.byCourse.c1.classes).toHaveLength(1);
    expect(result.current.byCourse.c2.classes).toBeNull();
  });
});

describe("useSetCartItemClass", () => {
  it("thành công: gọi service và làm mới giỏ", async () => {
    const setClass = vi.spyOn(cartService, "setClass").mockResolvedValue(undefined);
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useSetCartItemClass(), { wrapper });
    act(() => result.current.mutate({ courseId: "c1", classId: "k1" }));
    await waitFor(() => expect(setClass).toHaveBeenCalledWith("c1", "k1"));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["cart", "detail"] }));
  });

  it("409 CLASS_FULL: báo câu tiếng Việt + tải lại danh sách lớp của khoá", async () => {
    vi.spyOn(cartService, "setClass").mockRejectedValueOnce(new ApiError(409, "CLASS_FULL", "class is full"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useSetCartItemClass(), { wrapper });
    act(() => result.current.mutate({ courseId: "c1", classId: "k1" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Lớp này vừa hết chỗ. Vui lòng chọn lớp khác."));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes", "c1"] });
  });
});

describe("useAddToCart với lớp", () => {
  it("{ courseId, classId } gọi service kèm lớp; chuỗi courseId gọi như cũ", async () => {
    const add = vi.spyOn(cartService, "addToCart").mockResolvedValue({ id: "ci", course_id: "c1" });
    const { wrapper } = setup();
    const { result } = renderHook(() => useAddToCart(), { wrapper });
    act(() => result.current.mutate({ courseId: "c1", classId: "k1" }));
    await waitFor(() => expect(add).toHaveBeenLastCalledWith("c1", "k1"));
    act(() => result.current.mutate("c2"));
    await waitFor(() => expect(add).toHaveBeenLastCalledWith("c2"));
  });

  it("CLASS_FULL: toast tiếng Việt và tải lại lớp của khoá", async () => {
    vi.spyOn(cartService, "addToCart").mockRejectedValueOnce(new ApiError(409, "CLASS_FULL", "class is full"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useAddToCart(), { wrapper });
    act(() => result.current.mutate({ courseId: "c1", classId: "k1" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Lớp này vừa hết chỗ. Vui lòng chọn lớp khác."));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes", "c1"] });
  });
});

describe("useEnrollCourse với lớp", () => {
  it("gửi lớp đã chọn; thành công làm mới lớp của khoá (is_member đổi)", async () => {
    const enroll = vi.spyOn(courseService, "enroll").mockResolvedValue({ message: "ok" });
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useEnrollCourse(), { wrapper });
    act(() => result.current.mutate({ courseId: "c1", classId: "k1" }));
    await waitFor(() => expect(enroll).toHaveBeenCalledWith("c1", "k1"));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes", "c1"] }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-class", "c1"] }));
    // Số "N học viên" ở đầu trang khoá phải tăng ngay, không chờ tải lại trang.
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["courses", "detail"] }));
  });

  it("đơn 0đ hoàn tất ngay cũng tải lại chi tiết khoá (số học viên)", async () => {
    vi.spyOn(orderService, "createOrder").mockResolvedValue({
      id: "o1",
      status: "completed",
      total_amount: 0,
      items: [{ course_id: "c1" }],
    } as never);
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    act(() => result.current.mutate({ source: "buy_now", course_ids: ["c1"] } as never));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["courses", "detail"] }));
  });

  it("không chọn lớp: courseService.enroll(courseId) như cũ", async () => {
    const enroll = vi.spyOn(courseService, "enroll").mockResolvedValue({ message: "ok" });
    const { wrapper } = setup();
    const { result } = renderHook(() => useEnrollCourse(), { wrapper });
    act(() => result.current.mutate("c1"));
    await waitFor(() => expect(enroll).toHaveBeenCalledWith("c1"));
  });

  it("CLASS_NOT_OPEN: mô tả lỗi nói lớp không còn mở", async () => {
    vi.spyOn(courseService, "enroll").mockRejectedValueOnce(new ApiError(400, "CLASS_NOT_OPEN", "closed"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useEnrollCourse(), { wrapper });
    act(() => result.current.mutate({ courseId: "c1", classId: "k1" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][1]).toEqual({ description: "Lớp này không còn mở đăng ký. Vui lòng chọn lớp khác." });
    expect(openClassesInvalidated(invalidate)).toBe(true);
  });
});

describe("useCreateOrder khi lớp hết chỗ", () => {
  it("tải lại mọi danh sách lớp và KHÔNG toast (nơi gọi tự báo kèm tên lớp)", async () => {
    vi.spyOn(orderService, "createOrder").mockRejectedValueOnce(new ApiError(409, "CLASS_FULL", "class is full"));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await result.current
        .mutateAsync({ source: "buy_now", course_ids: ["c1"], idempotency_key: "key" })
        .catch(() => undefined);
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes"] });
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("409 COURSE_NO_OPEN_CLASS (khoá học theo lớp chưa mở lớp)", () => {
  const NO_CLASS = "Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng";
  const noClassError = () => new ApiError(409, "COURSE_NO_OPEN_CLASS", "no open class");

  it("thêm giỏ: toast câu theo contract và tải lại lớp của khoá (trang đổi sang 'đăng ký nhận thông báo')", async () => {
    vi.spyOn(cartService, "addToCart").mockRejectedValueOnce(noClassError());
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useAddToCart(), { wrapper });
    act(() => result.current.mutate("c1"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(NO_CLASS));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes", "c1"] });
  });

  it("đăng ký miễn phí: toast kèm lý do và tải lại lớp của khoá", async () => {
    vi.spyOn(courseService, "enroll").mockRejectedValueOnce(noClassError());
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useEnrollCourse(), { wrapper });
    act(() => result.current.mutate("c1"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Đăng ký thất bại", { description: NO_CLASS }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes", "c1"] });
  });

  it("tạo đơn: tải lại mọi danh sách lớp và KHÔNG toast (nơi gọi tự báo kèm đường về trang khoá học)", async () => {
    vi.spyOn(orderService, "createOrder").mockRejectedValueOnce(noClassError());
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await result.current
        .mutateAsync({ source: "cart", course_ids: ["c1"], idempotency_key: "key" })
        .catch(() => undefined);
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["open-classes"] });
    expect(toast.error).not.toHaveBeenCalled();
  });
});

const order = (over: Record<string, unknown>) =>
  ({
    id: "o1", order_number: "ORD-1", subtotal: 0, discount_amount: 0, tax_amount: 0, total_amount: 500000,
    currency: "VND", status: "pending", items: [{ id: "i1", course_id: "c1" }], created_at: "2026-01-01T00:00:00Z", ...over,
  }) as never;
const invalidatedKeys = (invalidate: { mock: { calls: unknown[][] } }) =>
  invalidate.mock.calls.map(([arg]) => JSON.stringify((arg as { queryKey: unknown }).queryKey));

describe("làm mới lớp sau khi mua (cache 30 giây không được hiện 'Chờ xếp lớp' sai)", () => {
  it("đơn 0đ hoàn tất ngay: làm mới lớp + my-class của các khoá trong đơn", async () => {
    vi.spyOn(orderService, "createOrder").mockResolvedValueOnce(order({ status: "completed", total_amount: 0 }));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ source: "buy_now", course_ids: ["c1"], idempotency_key: "k" });
    });
    expect(invalidatedKeys(invalidate)).toEqual(expect.arrayContaining(['["open-classes","c1"]', '["my-class","c1"]']));
  });

  it("đơn còn chờ thanh toán: chưa làm mới lớp (chưa ghi danh)", async () => {
    vi.spyOn(orderService, "createOrder").mockResolvedValueOnce(order({ status: "pending" }));
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ source: "buy_now", course_ids: ["c1"], idempotency_key: "k" });
    });
    expect(invalidatedKeys(invalidate).some((k) => k.includes("open-classes") || k.includes("my-class"))).toBe(false);
  });

  it("kiểm tra thanh toán ra completed: làm mới mọi lớp", async () => {
    vi.spyOn(orderService, "checkPayment").mockResolvedValueOnce({ order_id: "o1", status: "completed", amount: 1 } as never);
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCheckPayment(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync("o1");
    });
    expect(invalidatedKeys(invalidate)).toEqual(expect.arrayContaining(['["open-classes"]', '["my-class"]']));
  });

  it("kiểm tra thanh toán chưa xong: không làm mới lớp", async () => {
    vi.spyOn(orderService, "checkPayment").mockResolvedValueOnce({ order_id: "o1", status: "processing", amount: 1 } as never);
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCheckPayment(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync("o1");
    });
    expect(invalidatedKeys(invalidate).some((k) => k.includes("open-classes"))).toBe(false);
  });
});

describe("ghi danh xong thì giỏ hàng tải lại (backend đã gỡ khoá khỏi giỏ)", () => {
  it("đăng ký miễn phí ở trang khoá: làm mới giỏ + 'đã trong giỏ'", async () => {
    vi.spyOn(courseService, "enroll").mockResolvedValue({ message: "ok" });
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useEnrollCourse(), { wrapper });
    act(() => result.current.mutate("c1"));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["cart"] }));
  });

  it("đơn 0đ hoàn tất (từ giỏ hoặc Mua ngay): làm mới giỏ", async () => {
    vi.spyOn(orderService, "createOrder").mockResolvedValue({
      id: "o2",
      status: "completed",
      total_amount: 0,
      items: [{ course_id: "c1" }],
    } as never);
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    act(() => result.current.mutate({ source: "cart", course_ids: ["c1"] } as never));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["cart"] }));
  });

  it("đơn trả phí còn chờ chuyển khoản: chưa đụng giỏ", async () => {
    vi.spyOn(orderService, "createOrder").mockResolvedValue({
      id: "o3",
      status: "pending",
      total_amount: 199000,
      items: [{ course_id: "c1" }],
    } as never);
    const { wrapper, invalidate } = setup();
    const { result } = renderHook(() => useCreateOrder(), { wrapper });
    act(() => result.current.mutate({ source: "cart", course_ids: ["c1"] } as never));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["cart"] });
  });
});
