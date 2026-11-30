import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { info: vi.fn() } }));
vi.mock("@/hooks/use-courses", () => ({ useEnrolledCourses: () => ({ isFetched: true }) }));
const cartState = vi.hoisted(() => ({ inCart: false }));
vi.mock("@/hooks/queries/use-cart", () => ({ useIsInCart: () => ({ data: cartState.inCart, isFetched: true }) }));

import { useAuthStore } from "@/stores/auth.store";
import { savePendingCartIntent } from "@/lib/pending-cart-intent";
import { useResumePendingCartIntent } from "./use-resume-pending-cart-intent";

beforeEach(() => {
  cartState.inCart = false;
  window.sessionStorage.clear();
  useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true });
});

describe("useResumePendingCartIntent — giữ lớp đã chọn", () => {
  it("khách đã chọn lớp trước khi đăng nhập: tự thêm giỏ kèm đúng lớp đó", () => {
    savePendingCartIntent("c1", "toan-9", Date.now(), "k1");
    const addToCart = vi.fn();
    renderHook(() => useResumePendingCartIntent({ courseId: "c1", isEnrolled: false, addToCart }));
    expect(addToCart).toHaveBeenCalledWith("c1", "k1");
  });

  it("khoá ĐÃ có trong giỏ mà khách chọn lớp trước khi đăng nhập: áp lớp vào dòng giỏ, không bỏ im lặng", () => {
    cartState.inCart = true;
    savePendingCartIntent("c1", "toan-9", Date.now(), "k1");
    const addToCart = vi.fn();
    const setCartClass = vi.fn();
    renderHook(() => useResumePendingCartIntent({ courseId: "c1", isEnrolled: false, addToCart, setCartClass }));
    expect(setCartClass).toHaveBeenCalledWith("c1", "k1");
    expect(addToCart).not.toHaveBeenCalled();
  });

  it("khoá đã có trong giỏ và khách không chọn lớp: chỉ báo 'đã có trong giỏ'", () => {
    cartState.inCart = true;
    savePendingCartIntent("c1", "toan-9", Date.now());
    const setCartClass = vi.fn();
    renderHook(() => useResumePendingCartIntent({ courseId: "c1", isEnrolled: false, addToCart: vi.fn(), setCartClass }));
    expect(setCartClass).not.toHaveBeenCalled();
  });

  it("không chọn lớp: thêm giỏ không kèm lớp", () => {
    savePendingCartIntent("c1", "toan-9", Date.now());
    const addToCart = vi.fn();
    renderHook(() => useResumePendingCartIntent({ courseId: "c1", isEnrolled: false, addToCart }));
    expect(addToCart).toHaveBeenCalledWith("c1", undefined);
  });
});
