import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";
import { ApiError, ForbiddenError } from "@/lib/errors";
import { PLATFORM_FEE_EXPIRED_EVENT } from "@/lib/auth-events";
import { validateTierDraft } from "@/app/(admin)/admin/platform-fee/tier-form-dialog";
import { isShortNotice, paidUntilFromDateInput } from "@/app/(admin)/admin/platform-fee/assign-dialog";
import { isPartnerFeeExpiredError } from "./partner-fee-locked-notice";
import { PlatformFeeLockGuard } from "./platform-fee-lock-guard";
import type { PlatformFeeMy } from "@/services/platform-fee.service";

const nav = vi.hoisted(() => ({ path: "/teacher/courses", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
}));

const my = vi.hoisted(() => ({ value: null as PlatformFeeMy | null }));
vi.mock("@/services/platform-fee.service", async (orig) => {
  const actual = await orig<typeof import("@/services/platform-fee.service")>();
  return {
    ...actual,
    platformFeeService: { ...actual.platformFeeService, getMy: vi.fn(async () => my.value) },
  };
});

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn(), info: vi.fn() } }));

function subscription(locked: boolean, daysLeft: number): PlatformFeeMy {
  return {
    owner_type: "TEACHER",
    owner_id: "t1",
    enforced: true,
    subscription: {
      id: "s1",
      owner_type: "TEACHER",
      owner_id: "t1",
      period: "MONTHLY",
      status: locked ? "LOCKED" : "ACTIVE",
      locked,
      paid_until: "2026-12-20T00:00:00Z",
      days_left: daysLeft,
    },
  };
}

describe("validateTierDraft", () => {
  const base = { target: "TEACHER" as const, name: "Cơ bản", scale: "<= 50", description: "", active: true };
  it("nhận giá kỳ dài rẻ hơn", () => {
    const r = validateTierDraft({ ...base, monthly: "500000", quarterly: "1350000", yearly: "4800000" });
    expect("input" in r && r.input.quarterly_price).toBe(1350000);
  });
  it("từ chối quý không rẻ hơn 3 tháng và năm không rẻ hơn 4 quý", () => {
    const r = validateTierDraft({ ...base, monthly: "500000", quarterly: "1500000", yearly: "6000000" });
    expect("errors" in r && r.errors.quarterly).toBeTruthy();
    expect("errors" in r && r.errors.yearly).toBeTruthy();
  });
  it("từ chối giá âm / quá 2 số lẻ", () => {
    const r = validateTierDraft({ ...base, monthly: "-1", quarterly: "1.234", yearly: "" });
    expect("errors" in r && Object.keys(r.errors)).toEqual(expect.arrayContaining(["monthly", "quarterly", "yearly"]));
  });
});

describe("paidUntilFromDateInput", () => {
  it("đổi ngày sang cuối ngày giờ Việt Nam, rỗng thì để backend mặc định", () => {
    expect(paidUntilFromDateInput("2027-01-31")).toBe("2027-01-31T23:59:59+07:00");
    expect(paidUntilFromDateInput("")).toBeUndefined();
  });

  it("hạn dưới 30 ngày bị coi là báo trước ngắn (cần admin cho phép)", () => {
    const now = new Date("2027-01-01T00:00:00+07:00").getTime();
    expect(isShortNotice("2027-01-20", now)).toBe(true);
    expect(isShortNotice("2027-02-15", now)).toBe(false);
    expect(isShortNotice("", now)).toBe(false);
  });
});

describe("isPartnerFeeExpiredError", () => {
  it("chỉ nhận 403 PARTNER_FEE_EXPIRED", () => {
    expect(isPartnerFeeExpiredError(new ForbiddenError("x", "PARTNER_FEE_EXPIRED"))).toBe(true);
    expect(isPartnerFeeExpiredError(new ForbiddenError("x", "LESSON_LOCKED"))).toBe(false);
    expect(isPartnerFeeExpiredError(new ApiError(500, "PARTNER_FEE_EXPIRED", "x"))).toBe(false);
  });
});

describe("PlatformFeeLockGuard", () => {
  beforeEach(() => {
    nav.path = "/teacher/courses";
    nav.replace.mockReset();
    toastError.mockReset();
    useAuthStore.setState({ isAuthenticated: true, activeRole: "TEACHER", activeOrg: null });
  });

  it("còn <= 30 ngày: hiện banner nhắc, không chuyển trang", async () => {
    my.value = subscription(false, 12);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    expect((await screen.findByRole("status")).textContent).toContain("còn 12 ngày");
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("banner hiện thì báo chiều cao cho <main> (--app-banner-h) để trang lấp đầy màn hình trừ đi, gỡ khi banner mất", async () => {
    const offset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 56 });
    try {
      my.value = subscription(false, 12);
      const { container, unmount } = renderWithQuery(
        <main>
          <PlatformFeeLockGuard feeHref="/teacher/platform-fee" />
        </main>
      );
      await screen.findByRole("status");
      const host = container.querySelector("main") as HTMLElement;
      expect(host.style.getPropertyValue("--app-banner-h")).toBe("56px");
      unmount();
      expect(host.style.getPropertyValue("--app-banner-h")).toBe("");
    } finally {
      if (offset) Object.defineProperty(HTMLElement.prototype, "offsetHeight", offset);
    }
  });

  it("còn xa hạn: không hiện gì", async () => {
    my.value = subscription(false, 90);
    const { container } = renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    await waitFor(() => expect(container.innerHTML).toBe(""));
  });

  it("đã khoá: banner đỏ và chuyển về trang Phí sàn", async () => {
    my.value = subscription(true, 0);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    expect((await screen.findByRole("alert")).textContent).toContain("tạm khoá");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/teacher/platform-fee"));
  });

  it("đang ở trang Phí sàn thì không chuyển nữa", async () => {
    nav.path = "/teacher/platform-fee";
    my.value = subscription(true, 0);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    await screen.findByRole("alert");
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it("API trả PLATFORM_FEE_EXPIRED: chủ đăng ký được chuyển về trang Phí sàn", async () => {
    my.value = subscription(false, 90);
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    act(() => {
      window.dispatchEvent(new CustomEvent(PLATFORM_FEE_EXPIRED_EVENT, { detail: { ownerType: "TEACHER", paidUntil: null } }));
    });
    expect(nav.replace).toHaveBeenCalledWith("/teacher/platform-fee");
  });

  it("nhân sự của trung tâm hết hạn: chỉ báo liên hệ chủ trung tâm, không chuyển trang", async () => {
    useAuthStore.setState({ activeRole: "ORG_TEACHER", activeOrg: { id: "o1", name: "TT" } });
    renderWithQuery(<PlatformFeeLockGuard feeHref="/teacher/platform-fee" />);
    act(() => {
      window.dispatchEvent(new CustomEvent(PLATFORM_FEE_EXPIRED_EVENT, { detail: { ownerType: "ORG", paidUntil: null } }));
    });
    expect(nav.replace).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalled();
  });
});
