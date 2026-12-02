/**
 * Q6-PG-01: phụ huynh không đăng ký / thêm giỏ / mua khoá cho mình (cart, "Khoá học của tôi" và khu học đều
 * dành cho học viên). Các nút đó bị ẩn, thay bằng "Mua cho con" (đơn thuộc về con); học viên và khách vẫn thấy đủ nút.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore, type UnifiedRole } from "@/stores/auth.store";
import type { CourseDetail } from "@/types/course";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/services/cart.service", () => ({
  cartService: {
    getCart: vi.fn().mockResolvedValue({ items: [], total: 0, total_item: 0 }),
    addToCart: vi.fn().mockResolvedValue(undefined),
    isInCart: vi.fn().mockResolvedValue(false),
    removeFromCart: vi.fn(),
    clearCart: vi.fn(),
  },
}));
vi.mock("@/services/course.service", () => ({
  courseService: { getEnrolledCourses: vi.fn().mockResolvedValue([]) },
}));
const switchMutate = vi.fn();
vi.mock("@/hooks/queries/use-auth", async (orig) => ({
  ...(await orig<typeof import("@/hooks/queries/use-auth")>()),
  useSwitchRole: () => ({ mutate: switchMutate, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import { CourseDetailSidebar } from "./course-detail-sidebar";
import { cartService } from "@/services/cart.service";
import { savePendingCartIntent } from "@/lib/pending-cart-intent";

const base = {
  id: "course-1", slug: "python-co-ban", title: "Python cơ bản", thumbnail: "https://example.com/t.jpg",
  duration: 60, lessonCount: 3, instructor: { id: "gv-1", name: "Giảng viên" },
  category: { id: "cat-1", name: "Lập trình", slug: "lap-trinh" },
};
const paid = { ...base, price: 499000, sections: [{ lessons: [{ isFreePreview: true }] }] } as unknown as CourseDetail;
const free = { ...base, price: 0, sections: [] } as unknown as CourseDetail;

function renderSidebar(course: CourseDetail, isEnrolled = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CourseDetailSidebar course={course} isEnrolled={isEnrolled} progress={0} onEnroll={vi.fn()} onStartLearning={vi.fn()} onTrial={vi.fn()} />
    </QueryClientProvider>
  );
}

const PARENT_ROLE = { id: "r-p", type: "system" as const, role_name: "PARENT", display_name: "PARENT" };
const STUDENT_ROLE = { id: "r-s", type: "system" as const, role_name: "STUDENT", display_name: "STUDENT" };
const ORG_STUDENT_ROLE = {
  id: "r-o", type: "organization" as const, role_name: "ORG_STUDENT", display_name: "ORG_STUDENT", organization_id: "o1",
};

function signIn(role: "PARENT" | "STUDENT", roles: UnifiedRole[] = [PARENT_ROLE]) {
  useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true, hasHydrated: true, activeRole: role, roles });
}

beforeEach(() => {
  window.sessionStorage.clear();
  vi.mocked(cartService.addToCart).mockClear();
  switchMutate.mockClear();
});
afterEach(() => useAuthStore.getState().clearServerSession());

describe("CourseDetailSidebar — vai Phụ huynh (Q6-PG-01)", () => {
  it("khoá trả phí: không có Thêm vào giỏ / Mua ngay / thanh mua / mã giảm giá / xem thử, có Mua cho con", () => {
    signIn("PARENT");
    renderSidebar(paid);
    expect(screen.getByRole("button", { name: "Mua cho con" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thêm vào giỏ/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mua ngay" })).toBeNull();
    expect(screen.queryByTestId("mobile-buy-bar")).toBeNull();
    expect(screen.queryByText("Mã giảm giá")).toBeNull();
    expect(screen.queryByRole("button", { name: "Xem thử miễn phí" })).toBeNull();
  });

  it("khoá miễn phí: không có nút Đăng ký miễn phí, có Mua cho con", () => {
    signIn("PARENT");
    renderSidebar(free);
    expect(screen.getByRole("button", { name: "Mua cho con" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Đăng ký miễn phí" })).toBeNull();
  });

  it("khoá đã ghi danh từ trước: không có nút Bắt đầu học (khu học trả 403 cho phụ huynh)", () => {
    signIn("PARENT");
    renderSidebar(free, true);
    expect(screen.queryByRole("button", { name: "Bắt đầu học" })).toBeNull();
  });

  it("ý định thêm giỏ của khách, đăng nhập bằng Phụ huynh: bị xoá và KHÔNG tự thêm vào giỏ", async () => {
    savePendingCartIntent("course-1", "python-co-ban");
    signIn("PARENT");
    renderSidebar(paid);
    await waitFor(() => expect(window.sessionStorage.length).toBe(0));
    expect(cartService.addToCart).not.toHaveBeenCalled();
  });

  it("học viên vẫn thấy đủ nút mua", () => {
    signIn("STUDENT");
    renderSidebar(paid);
    expect(screen.queryByTestId("parent-buy-for-child")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/ }));
    expect(screen.getByRole("button", { name: "Mua ngay" })).toBeTruthy();
  });
});

describe("CourseDetailSidebar — Phụ huynh mua cho con", () => {
  it("chỉ có vai Phụ huynh: nói rõ khoá ghi danh vào tài khoản con, không có nút chuyển vai", () => {
    signIn("PARENT", [PARENT_ROLE]);
    renderSidebar(paid);
    const panel = screen.getByTestId("parent-buy-for-child");
    expect(panel.textContent).toContain("Khoá học được ghi danh vào tài khoản của con.");
    expect(screen.queryByRole("button", { name: "Chuyển vai trò" })).toBeNull();
  });

  it("bấm Mua cho con mở hộp mua (chọn con)", async () => {
    signIn("PARENT", [PARENT_ROLE]);
    renderSidebar(paid);
    fireEvent.click(screen.getByRole("button", { name: "Mua cho con" }));
    expect(await screen.findByRole("dialog", { name: "Mua cho con" })).toBeTruthy();
  });

  it("có cả vai Học viên: vẫn có Mua cho con, và nút chuyển đúng vai Học viên để tự học", () => {
    signIn("PARENT", [PARENT_ROLE, STUDENT_ROLE]);
    renderSidebar(paid);
    expect(screen.getByRole("button", { name: "Mua cho con" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Chuyển vai trò" }));
    expect(switchMutate).toHaveBeenCalledWith({ role_id: "r-s", role_type: "system", organization_id: undefined });
  });

  it("vai tuỳ biến của tổ chức không tính là vai Học viên chuyển được", () => {
    signIn("PARENT", [PARENT_ROLE, ORG_STUDENT_ROLE]);
    renderSidebar(paid);
    expect(screen.queryByRole("button", { name: "Chuyển vai trò" })).toBeNull();
  });
});
